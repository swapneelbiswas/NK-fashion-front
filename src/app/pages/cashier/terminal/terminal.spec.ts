import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { DemoUser } from '@models/demo-user.model';
import { JewelleryItemResponse, JewelleryItemStatus } from '@models/nk-fashion.model';
import { PosProduct, PosSeed } from '@models/pos.model';
import { PosTerminal } from '@pages/cashier/terminal/terminal';
import { DemoUserService } from '@services/auth/demo-user.service';
import { JewelleryService } from '@services/jewellery/jewellery.service';
import { POS_STORAGE_KEY, PosDataService } from '@services/pos/pos-data.service';
import { ProductService } from '@services/product/product.service';

const SAREE: PosProduct = {
  id: '1',
  name: 'Saree',
  sku: 'SAR-1',
  category: 'Saree',
  price: 1000,
  stock: 5,
  warehouseStock: 0,
  mumbaiStock: 0,
};
const RING: PosProduct = { ...SAREE, id: 'JWL-7', name: 'Ring', sku: 'RING-7', jewelleryItemId: 7 };

describe('PosTerminal', () => {
  let pos: PosTerminal;
  let jewellery: jasmine.SpyObj<JewelleryService>;

  /**
   * Opens the terminal, as after a page reload.
   *
   * @returns The terminal.
   */
  function openTerminal(): PosTerminal {
    const seed: PosSeed = {
      records: {
        shiftOpeningFloat: 5000,
        sales: [],
        returns: [],
        floatEntries: [],
        parkedOrders: [],
        soldDemoPieces: [],
      },
      products: [],
      jewellery: [],
    };
    const posData: PosDataService = new PosDataService({
      get: () => of(seed),
    } as unknown as HttpClient);
    posData.load().subscribe();
    return new PosTerminal(
      {} as ActivatedRoute,
      {} as ProductService,
      jewellery,
      { detectChanges: (): void => undefined } as ChangeDetectorRef,
      posData,
      {
        findByPin: (pin: string) => of(pin === '1111' ? ({ name: 'Manager' } as DemoUser) : null),
      } as DemoUserService,
    );
  }

  afterEach(() => localStorage.removeItem(POS_STORAGE_KEY));

  beforeEach(() => {
    localStorage.removeItem(POS_STORAGE_KEY);
    spyOn(window, 'alert');
    jewellery = jasmine.createSpyObj<JewelleryService>('JewelleryService', [
      'updateJewelleryItemStatus',
      'getJewelleryItemByBarcode',
    ]);
    pos = openTerminal();
  });

  it('sells a tracked jewellery piece only once', () => {
    pos.addProductToCart(RING);
    pos.addProductToCart(RING);
    pos.updateQuantity(RING.id, 1);
    expect(pos.cartItems.map((item) => item.quantity)).toEqual([1]);

    pos.parkCurrentCart();
    pos.addProductToCart(RING);
    expect(pos.cartItems.length).toBe(0);
  });

  it('keeps the open sale when an old receipt is reprinted', () => {
    pos.addProductToCart(SAREE);
    pos.processCheckout();
    pos.closeReceipt();
    pos.addProductToCart(SAREE);
    pos.openReceipt(pos.salesHistory[0]);
    pos.closeReceipt();
    expect(pos.checkoutComplete).toBeFalse();
    expect(pos.cartItems.length).toBe(1);
  });

  it('parks the open sale when another one is resumed', () => {
    pos.addProductToCart(SAREE);
    pos.parkCurrentCart();
    pos.addProductToCart(RING);
    pos.resumeParkedOrder(pos.parkedOrders[0]);
    expect(pos.cartItems[0].product).toEqual(SAREE);
    expect(pos.parkedOrders.map((order) => order.items[0].product)).toEqual([RING]);
  });

  it('completes a sale only when the payment covers the total', () => {
    pos.addProductToCart(SAREE);
    pos.cashTendered = 1;
    pos.processCheckout();
    expect(pos.checkoutComplete).toBeFalse();

    pos.paymentMethod = 'Split';
    pos.cashSplitPaid = 1001;
    pos.processCheckout();
    expect(pos.checkoutComplete).toBeFalse();

    pos.cashSplitPaid = 400;
    pos.processCheckout();
    expect(pos.checkoutComplete).toBeTrue();
  });

  it('includes 10% GST and keeps whole cents', () => {
    pos.addProductToCart({ ...SAREE, price: 189.95 });
    pos.updateQuantity(SAREE.id, 2);
    expect(pos.getSubtotal()).toBe(569.85);
    expect(pos.getTaxAmount()).toBe(51.8);
    pos.cashTendered = 600;
    expect(pos.getChangeDue()).toBe(30.15);
    pos.processCheckout();
    expect(pos.salesHistory[0].taxAmount).toBe(51.8);
  });

  it('refuses a scanned piece priced in another currency', () => {
    jewellery.getJewelleryItemByBarcode.and.returnValue(
      of({ id: 9, barcode: 'X9', status: 'InStock', currencyCode: 'INR' } as JewelleryItemResponse),
    );
    pos.barcodeInput = 'X9';
    pos.scanBarcode();
    expect(pos.cartItems.length).toBe(0);
  });

  it('limits a discount to the price of the line', () => {
    pos.addProductToCart(SAREE);
    pos.updateQuantity(SAREE.id, 1);
    pos.applyItemDiscount(SAREE.id, 5000);
    expect(pos.cartItems[0].discount).toBe(2000);
    pos.updateQuantity(SAREE.id, -1);
    expect(pos.cartItems[0].discount).toBe(1000);
  });

  /**
   * Sells three sarees with a $1,000 discount and finds the sale for a return.
   */
  function sellThreeDiscounted(): void {
    pos.addProductToCart(SAREE);
    pos.updateQuantity(SAREE.id, 2);
    pos.applyItemDiscount(SAREE.id, 1000);
    pos.processCheckout();
    pos.returnSearchInvoice = pos.salesHistory[0].invoice;
    pos.closeReceipt();
    pos.searchInvoiceForReturn();
  }

  /**
   * Returns a number of units of the selected item.
   *
   * @param quantity Units to return.
   */
  function returnItems(quantity: number): void {
    pos.returnQuantity = quantity;
    pos.enteredPin = '1111';
    pos.processItemReturn();
  }

  it('refunds what was paid, and never more', () => {
    const before: number = pos.returnsHistory.length;
    sellThreeDiscounted();

    returnItems(4);
    returnItems(0);
    returnItems(1.5);
    expect(pos.returnsHistory.length).toBe(before);

    returnItems(1);
    returnItems(2);
    returnItems(1);
    const refunds: number[] = pos.returnsHistory
      .slice(0, pos.returnsHistory.length - before)
      .map((record) => record.refundAmount);
    expect(refunds).toEqual([1333.33, 666.67]);
  });

  it('counts split cash and cash refunds in the drawer', () => {
    const opening: number = pos.totalCashInDrawer;
    pos.addProductToCart(SAREE);
    pos.updateQuantity(SAREE.id, 1);
    pos.paymentMethod = 'Split';
    pos.cashSplitPaid = 1500;
    pos.processCheckout();
    expect(pos.totalCashInDrawer).toBe(opening + 1500);

    pos.returnSearchInvoice = pos.salesHistory[0].invoice;
    pos.closeReceipt();
    pos.searchInvoiceForReturn();
    pos.returnRefundType = 'Original Payment';
    returnItems(1);
    expect(pos.totalCashInDrawer).toBe(opening + 500);
    returnItems(1);
    expect(pos.totalCashInDrawer).toBe(opening);
  });

  it('completes a jewellery sale after the piece is marked as sold', () => {
    jewellery.updateJewelleryItemStatus.and.returnValue(of({} as JewelleryItemResponse));
    pos.productsCatalog = [SAREE, RING];
    pos.addProductToCart(RING);
    pos.processCheckout();
    expect(pos.checkoutComplete).toBeTrue();
    expect(pos.productsCatalog).toEqual([SAREE]);
  });

  it('sells nothing if a piece cannot be marked as sold', () => {
    const chain: PosProduct = { ...RING, id: 'JWL-8', sku: 'CHAIN-8', jewelleryItemId: 8 };
    jewellery.updateJewelleryItemStatus.and.callFake((id: number) =>
      id === 8 ? throwError(() => new Error('offline')) : of({} as JewelleryItemResponse),
    );
    const sales: number = pos.salesHistory.length;
    pos.addProductToCart(RING);
    pos.addProductToCart(chain);
    pos.processCheckout();

    expect(pos.checkoutComplete).toBeFalse();
    expect(pos.salesHistory.length).toBe(sales);
    expect(pos.cartItems.length).toBe(2);
    expect(pos.savingSale).toBeFalse();
    expect(pos.saleError).toContain('CHAIN-8');
    expect(jewellery.updateJewelleryItemStatus.calls.mostRecent().args).toEqual([
      7,
      { status: JewelleryItemStatus.InStock },
    ]);
  });

  it('refuses a scanned piece that is not in stock', () => {
    jewellery.getJewelleryItemByBarcode.and.returnValue(
      of({ id: 9, barcode: 'X9', status: 'Sold' } as JewelleryItemResponse),
    );
    pos.barcodeInput = 'X9';
    pos.scanBarcode();
    expect(pos.cartItems.length).toBe(0);
  });

  it('does not take cash out of the drawer for store credit', () => {
    sellThreeDiscounted();
    const before: number = pos.totalCashInDrawer;
    returnItems(1);
    expect(pos.returnsHistory.length).toBe(1);
    expect(pos.totalCashInDrawer).toBe(before);
  });

  it('refuses a refund with a wrong PIN', () => {
    sellThreeDiscounted();
    pos.enteredPin = '0000';
    pos.processItemReturn();
    expect(pos.returnsHistory.length).toBe(0);
  });

  it('keeps sales, refunds and parked orders after a reload', () => {
    sellThreeDiscounted();
    returnItems(1);
    pos.addProductToCart(SAREE);
    pos.parkCurrentCart();
    const invoice: string = pos.salesHistory[0].invoice;
    const cash: number = pos.totalCashInDrawer;

    pos = openTerminal();
    expect(pos.totalCashInDrawer).toBe(cash);
    expect(pos.parkedOrders.length).toBe(1);
    expect(pos.returnsHistory[0].approvedBy).toBe('Manager');

    pos.returnSearchInvoice = invoice;
    pos.searchInvoiceForReturn();
    expect(pos.returnableQuantity).toBe(2);
  });

  it('numbers invoices in order', () => {
    for (let i: number = 0; i < 2; i++) {
      pos.addProductToCart(SAREE);
      pos.processCheckout();
      pos.closeReceipt();
    }
    expect(pos.salesHistory.map((sale) => sale.invoice.slice(-4))).toEqual(['0002', '0001']);
  });

  it('carries the cash over to the next shift', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    pos.addProductToCart(SAREE);
    pos.processCheckout();
    pos.closeReceipt();
    pos.startNewShift();
    expect(pos.shiftOpeningFloat).toBe(6000);
    expect(pos.totalCashInDrawer).toBe(6000);
  });

  it('sells a demo piece only once, even from two windows', () => {
    const piece: PosProduct = { ...RING, isDemo: true };
    const other: PosTerminal = openTerminal();
    pos.addProductToCart(piece);
    other.addProductToCart(piece);
    pos.processCheckout();
    other.processCheckout();
    expect(pos.checkoutComplete).toBeTrue();
    expect(other.checkoutComplete).toBeFalse();
    expect(other.salesHistory.length).toBe(1);
    expect(jewellery.updateJewelleryItemStatus).not.toHaveBeenCalled();
    expect(openTerminal()['records'].soldDemoPieces).toEqual([7]);
  });
});
