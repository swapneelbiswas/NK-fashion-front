import { ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { JewelleryItemResponse, JewelleryItemStatus } from '@models/nk-fashion.model';
import { PosProduct, PosTerminal } from '@pages/cashier/terminal/terminal';
import { JewelleryService } from '@services/jewellery/jewellery.service';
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

  beforeEach(() => {
    spyOn(window, 'alert');
    jewellery = jasmine.createSpyObj<JewelleryService>('JewelleryService', [
      'updateJewelleryItemStatus',
      'getJewelleryItemByBarcode',
    ]);
    pos = new PosTerminal(
      {} as ActivatedRoute,
      {} as ProductService,
      jewellery,
      { detectChanges: (): void => undefined } as ChangeDetectorRef,
    );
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
    expect(pos.cartItems[0].product).toBe(SAREE);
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

  it('limits a discount to the price of the line', () => {
    pos.addProductToCart(SAREE);
    pos.updateQuantity(SAREE.id, 1);
    pos.applyItemDiscount(SAREE.id, 5000);
    expect(pos.cartItems[0].discount).toBe(2000);
    pos.updateQuantity(SAREE.id, -1);
    expect(pos.cartItems[0].discount).toBe(1000);
  });

  /**
   * Sells three sarees with a ₹1,000 discount and finds the sale for a return.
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
    pos.enteredPin = pos.returnSupervisorPin;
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
    returnItems(1);
    expect(pos.totalCashInDrawer).toBe(opening + 1500); // store credit

    pos.returnsHistory.shift();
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
});
