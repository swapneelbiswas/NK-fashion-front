import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { catchError, defaultIfEmpty, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { environment } from '@env/environment';
import { DemoUser } from '@models/demo-user.model';
import {
  CustomerResponse,
  InventoryBalanceResponse,
  JewelleryItemResponse,
  JewelleryItemStatus,
  OrderResponse,
  PRODUCT_TYPE_LABELS,
  PagedJewelleryItemResponse,
  ProductResponse,
  ProductType,
  ProductVariantResponse,
  StoreLocationResponse,
} from '@models/nk-fashion.model';
import {
  CashFloatEntry,
  CompletedSaleItem,
  ParkedOrder,
  PosProduct,
  PosRecords,
  PosSeed,
  RegisterItem,
  ReturnItemRecord,
} from '@models/pos.model';
import { AuthStateService } from '@services/auth/auth-state';
import { DemoUserService } from '@services/auth/demo-user.service';
import { CustomerService } from '@services/customer/customer.service';
import { InventoryService } from '@services/inventory/inventory.service';
import { JewelleryService } from '@services/jewellery/jewellery.service';
import { PosDataService } from '@services/pos/pos-data.service';
import { ProductService } from '@services/product/product.service';
import { StoreLocationService } from '@services/store-location/store-location.service';
import { PriceChangedError, StoreOrderService } from '@services/store-order/store-order.service';
import { PortalHeader } from '@shared-components/portal-header/portal-header';
import { Sidebar } from '@shared-components/sidebar/sidebar';
import { apiErrorMessage } from '@utils/api-error';
import { RECEIPT_STORE } from '@utils/constants';
import { formatMoney, GST_PERCENT, includedGst, LOYALTY_POINT_VALUE, MoneyPipe, STORE_CURRENCY, toMoney } from '@utils/money';

export type CashierTab = 'terminal' | 'parked' | 'history' | 'returns' | 'catalog' | 'shift';

/** What the register loads from the API. */
interface PosApiData {
  products: ProductResponse[];
  balances: InventoryBalanceResponse[];
  stores: StoreLocationResponse[];
  jewellery: PagedJewelleryItemResponse | null;
  customers: CustomerResponse[];
}

/** Where the register remembers its store. */
const STORE_KEY: string = 'nk_pos_store';

/**
 * Next document number of this year, such as INV-2026-0090.
 *
 * @param prefix Document type.
 * @param used Numbers already used.
 * @returns A number one higher than the highest used this year.
 */
function nextNumber(prefix: string, used: string[]): string {
  const start: string = `${prefix}-${new Date().getFullYear()}-`;
  const last: number = used
    .filter((value: string): boolean => value.startsWith(start))
    .reduce((max: number, value: string): number => Math.max(max, Number(value.slice(start.length)) || 0), 0);
  return start + String(last + 1).padStart(4, '0');
}

/**
 * POS Cashier Terminal component.
 * Complete cashier terminal suite: Live Register Checkout, Parked Sales,
 * Sales Journal History, Returns & Exchanges, Multi-Store Catalog, and Shift Float Reconciliation.
 */
@Component({
  selector: 'app-pos-terminal',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MoneyPipe, PortalHeader, Sidebar],
  templateUrl: './terminal.html',
  styleUrls: ['./terminal.scss'],
})
export class PosTerminal implements OnInit {
  public activeTab: CashierTab = 'terminal';
  /** True with real accounts: sales go through the API. */
  public readonly isLive: boolean = !environment.mock_auth;
  public stores: StoreLocationResponse[] = [];
  /** The store this register sells from. */
  public storeId: number | null = null;
  public customers: CustomerResponse[] = [];
  public selectedCategory: string = 'All';

  // Catalog for register & inventory lookup
  public productsCatalog: PosProduct[] = [];
  public catalogError: string | null = null;

  /** Sales, refunds and cash movements, kept by PosDataService. */
  private records: PosRecords;

  // 1. Register Checkout State
  public cartItems: RegisterItem[] = [];
  public barcodeInput = String();
  public selectedCustomer = 'Walk-in Customer';
  public couponCode = String();
  public checkoutComplete = false;
  /** True while the sale is being saved. */
  public savingSale = false;
  public saleError: string | null = null;
  public completedInvoice = String();

  // Multi-tender Payment Config
  /** Store details on the receipt. */
  public readonly store: typeof RECEIPT_STORE = RECEIPT_STORE;
  /** GST rate shown next to the tax amount. */
  public readonly gstPercent: number = GST_PERCENT;
  public paymentMethod: 'Cash' | 'Card' | 'UPI' | 'Split' = 'Cash';
  public cashTendered = 0;
  public cashSplitPaid = 0;
  public cardSplitPaid = 0;
  public upiSplitPaid = 0;
  public loyaltyPointsToRedeem = 0;

  // 2. Receipt
  public receiptToPrint: CompletedSaleItem | null = null;
  /** True while showing the receipt of an earlier sale. */
  public isReprint = false;

  // 4. Returns & Exchanges State
  public returnSearchInvoice = 'INV-2026-0089';
  public foundSaleForReturn: CompletedSaleItem | null = null;
  public selectedItemToReturn: RegisterItem | null = null;
  public returnQuantity = 1;
  public returnReason = 'Size Mismatch';
  public returnRefundType: 'Store Credit Voucher' | 'Original Payment' = 'Store Credit Voucher';
  public enteredPin = String();
  public returnSuccessMessage: string | null = null;
  /** True while the refund PIN is being checked. */
  public savingReturn = false;

  // 5. Catalog Search State
  public catalogSearchQuery = String();

  // 6. Shift Drawer & Float State
  public newFloatType: 'CASH_IN' | 'CASH_OUT' = 'CASH_IN';
  public newFloatAmount = 50;
  public newFloatReason = 'Change Top-up';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly productService: ProductService,
    private readonly jewelleryService: JewelleryService,
    private readonly cd: ChangeDetectorRef,
    private readonly posData: PosDataService,
    private readonly demoUsers: DemoUserService,
    private readonly inventory: InventoryService,
    private readonly locations: StoreLocationService,
    private readonly customerService: CustomerService,
    private readonly storeOrders: StoreOrderService,
    private readonly authState: AuthStateService,
  ) {
    this.records = this.posData.current();
  }

  /**
   * Sales waiting to be resumed.
   * @returns Parked orders, oldest first.
   */
  public get parkedOrders(): ParkedOrder[] {
    return this.records.parkedOrders;
  }

  /**
   * Completed sales.
   * @returns Sales, newest first.
   */
  public get salesHistory(): CompletedSaleItem[] {
    return this.records.sales;
  }

  /**
   * Refunds.
   * @returns Refunds, newest first.
   */
  public get returnsHistory(): ReturnItemRecord[] {
    return this.records.returns;
  }

  /**
   * Petty cash movements in this shift.
   * @returns Movements, newest first.
   */
  public get floatEntries(): CashFloatEntry[] {
    return this.records.floatEntries;
  }

  /**
   * Cash in the drawer when the shift started.
   * @returns Opening float.
   */
  public get shiftOpeningFloat(): number {
    return this.records.shiftOpeningFloat;
  }

  /**
   * Reads URL route params or sub-routes to activate matching tab and loads live API catalog.
   */
  public ngOnInit(): void {
    this.route.url.subscribe(() => {
      const path: string = this.route.snapshot.routeConfig?.path || String();
      if (path.includes('completed-distribution-list')) {
        this.activeTab = 'history';
      } else if (path.includes('incomplete-distribution-list')) {
        this.activeTab = 'parked';
      } else if (path.includes('user-list')) {
        this.activeTab = 'returns';
      } else if (path.includes('hospital') || path.includes('service-list')) {
        this.activeTab = 'catalog';
      } else if (path.includes('option-list')) {
        this.activeTab = 'shift';
      } else {
        this.activeTab = 'terminal';
      }
      this.cd.markForCheck();
    });

    this.posData.load().subscribe((seed: PosSeed): void => {
      this.records = this.posData.current();
      this.loadLivePosCatalog(seed);
      this.cd.detectChanges();
    });
  }

  /**
   * Loads what can be sold: from pos.json with demo accounts, otherwise from the API.
   * @param seed Contents of pos.json.
   */
  private loadLivePosCatalog(seed: PosSeed): void {
    if (!this.isLive) {
      const pieces: PosProduct[] = seed.jewellery
        .filter((ji: JewelleryItemResponse): boolean => !this.records.soldDemoPieces.includes(ji.id))
        .map((ji: JewelleryItemResponse): PosProduct => ({
          ...this.mapJewelleryItemToPosProduct(ji),
          isDemo: true,
        }));
      this.showCatalog([...seed.products, ...pieces]);
      return;
    }

    forkJoin({
      products: this.productService.getProducts({ isActive: true }),
      balances: this.inventory.getBalances(),
      stores: this.locations.getLocations(true),
      jewellery: this.jewelleryService
        .getJewelleryItems({ status: JewelleryItemStatus.InStock, page: 1, pageSize: 50 })
        .pipe(catchError(() => of(null))),
      customers: this.customerService
        .getCustomers({ isActive: true, page: 1, pageSize: 100 })
        .pipe(catchError(() => of([]))),
    })
      .pipe(
        switchMap((data: PosApiData): Observable<{ data: PosApiData; clothing: PosProduct[] }> =>
          this.loadVariants(data.products, data.balances).pipe(
            map((clothing: PosProduct[]) => ({ data, clothing })),
          ),
        ),
      )
      .subscribe({
        next: ({ data, clothing }: { data: PosApiData; clothing: PosProduct[] }): void => {
          this.stores = data.stores;
          this.customers = data.customers;
          const pieces: PosProduct[] = (data.jewellery?.items ?? [])
            .filter((ji: JewelleryItemResponse): boolean => this.isInDollars(ji))
            .map((ji: JewelleryItemResponse): PosProduct => this.mapJewelleryItemToPosProduct(ji));
          this.showCatalog([...clothing, ...pieces]);
          this.selectStore(this.savedStoreId());
          this.cd.detectChanges();
        },
        error: (err: unknown): void => {
          console.error('[PosTerminal] Could not load the catalogue:', err);
          this.catalogError = apiErrorMessage(err, 'The products could not be loaded. Check the connection and reload.');
          this.cd.detectChanges();
        },
      });
  }

  /**
   * Loads the variants of all products that aren't jewellery, with their stock.
   * Jewellery is sold by the piece.
   *
   * @param products Active products.
   * @param balances Stock at all stores.
   * @returns Observable emitting the register's products.
   */
  private loadVariants(
    products: ProductResponse[],
    balances: InventoryBalanceResponse[],
  ): Observable<PosProduct[]> {
    const calls: Array<Observable<PosProduct[]>> = products
      .filter((p: ProductResponse): boolean => p.productType !== ProductType.Jewellery)
      .map((p: ProductResponse): Observable<PosProduct[]> =>
        this.productService.getProductVariants(p.id).pipe(
          map((variants: ProductVariantResponse[]): PosProduct[] =>
            variants
              .filter((v: ProductVariantResponse): boolean => v.isActive)
              .map((v: ProductVariantResponse): PosProduct => this.mapVariantToPosProduct(p, v, balances)),
          ),
        ),
      );
    return forkJoin(calls).pipe(
      defaultIfEmpty([]),
      map((lists: PosProduct[][]): PosProduct[] => lists.flat()),
    );
  }

  /**
   * Maps a variant to a product of the register.
   *
   * @param product Its product.
   * @param variant The variant.
   * @param balances Stock at all stores.
   * @returns The register's product.
   */
  private mapVariantToPosProduct(
    product: ProductResponse,
    variant: ProductVariantResponse,
    balances: InventoryBalanceResponse[],
  ): PosProduct {
    const own: InventoryBalanceResponse[] = balances.filter(
      (b: InventoryBalanceResponse): boolean => b.productVariantId === variant.id,
    );
    const option: string = [variant.size, variant.colour].filter(Boolean).join(' / ');
    return {
      id: `VAR-${variant.id}`,
      name: option ? `${product.name} (${option})` : product.name,
      sku: variant.sku,
      category: product.categories[0]?.name || PRODUCT_TYPE_LABELS[product.productType],
      price: variant.price,
      stock: 0,
      warehouseStock: 0,
      mumbaiStock: 0,
      productVariantId: variant.id,
      barcode: variant.barcode ?? own[0]?.barcode,
      stockByStore: Object.fromEntries(
        own.map((b: InventoryBalanceResponse) => [b.storeLocationId, b.quantityAvailable]),
      ),
    };
  }

  /**
   * Names who is at the register, for the receipt.
   *
   * @returns The signed-in user's name.
   */
  public get cashierName(): string {
    return this.authState.get()?.user_name ?? 'POS Cashier';
  }

  /**
   * Categories to filter by.
   *
   * @returns The categories of the loaded products.
   */
  public get categories(): string[] {
    return [...new Set(this.productsCatalog.map((p: PosProduct): string => p.category))];
  }

  /**
   * Chooses the store this register sells from, and remembers it.
   *
   * @param id Store location ID.
   */
  public selectStore(id: number | null): void {
    this.storeId = id;
    for (const product of this.productsCatalog) {
      if (product.stockByStore) product.stock = product.stockByStore[id ?? 0] ?? 0;
    }
    if (id) localStorage.setItem(STORE_KEY, String(id));
  }

  /**
   * Finds the store to start with.
   *
   * @returns The remembered store if it still exists, otherwise the first shop.
   */
  private savedStoreId(): number | null {
    const saved: number = Number(localStorage.getItem(STORE_KEY));
    const store: StoreLocationResponse | undefined =
      this.stores.find((s: StoreLocationResponse): boolean => s.id === saved) ??
      this.stores.find((s: StoreLocationResponse): boolean => s.locationType === 'Store') ??
      this.stores[0];
    return store?.id ?? null;
  }

  /**
   * Shows the products that can be sold.
   * @param products The products.
   */
  private showCatalog(products: PosProduct[]): void {
    this.productsCatalog = products;
    this.catalogError =
      products.length === 0 ? 'There are no products to sell. Check the connection and reload.' : null;
    this.cd.detectChanges();
  }

  /**
   * Checks that a piece is priced in the currency the register uses.
   *
   * @param ji Jewellery item.
   * @returns `false` if it is priced in another currency.
   */
  private isInDollars(ji: JewelleryItemResponse): boolean {
    return !ji.currencyCode || ji.currencyCode === STORE_CURRENCY;
  }

  /**
   * Maps a JewelleryItemResponse from the API into a PosProduct register item.
   *
   * @param ji Live jewellery item.
   * @returns Mapped PosProduct.
   */
  private mapJewelleryItemToPosProduct(ji: JewelleryItemResponse): PosProduct {
    return {
      id: `JWL-${ji.id}`,
      name: `${ji.productName} (${ji.metalType} ${ji.metalPurity})`,
      sku: ji.barcode,
      category: 'Jewellery',
      price: ji.sellingPrice,
      stock: 1,
      warehouseStock: 1,
      mumbaiStock: 0,
      jewelleryItemId: ji.id,
    };
  }

  /**
   * Switches the active tab view.
   * @param tab Target tab to switch to.
   */
  public switchTab(tab: CashierTab): void {
    this.activeTab = tab;
  }

  /**
   * Filtered product catalog by selected category pill.
   * @returns Array of filtered POS products.
   */
  public get filteredProducts(): PosProduct[] {
    if (this.selectedCategory === 'All') {
      return this.productsCatalog;
    }
    return this.productsCatalog.filter((p: PosProduct): boolean => p.category === this.selectedCategory);
  }

  /**
   * Filtered catalog by search query for multi-store lookup.
   * @returns Filtered products list.
   */
  public get searchedCatalog(): PosProduct[] {
    if (!this.catalogSearchQuery.trim()) {
      return this.productsCatalog;
    }
    const q: string = this.catalogSearchQuery.toLowerCase();
    return this.productsCatalog.filter(
      (p: PosProduct): boolean => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    );
  }

  /**
   * Total cash calculated currently inside register drawer.
   * @returns Cash in drawer sum.
   */
  public get totalCashInDrawer(): number {
    const cashSalesTotal: number = this.salesHistory.reduce(
      (acc: number, s: CompletedSaleItem): number => (s.shiftClosed ? acc : acc + s.cashAmount),
      0,
    );
    const cashRefundTotal: number = this.returnsHistory.reduce(
      (acc: number, r: ReturnItemRecord): number => (r.shiftClosed ? acc : acc + r.cashRefund),
      0,
    );

    const floatNet: number = this.floatEntries.reduce((acc: number, f: CashFloatEntry): number => {
      return f.type === 'CASH_IN' ? acc + f.amount : acc - f.amount;
    }, 0);

    return toMoney(this.shiftOpeningFloat + cashSalesTotal + floatNet - cashRefundTotal);
  }

  /**
   * Scans a product SKU or looks up a live jewellery barcode via GET /api/jewellery-items/barcode/{barcode}.
   */
  public scanBarcode(): void {
    const rawCode: string = this.barcodeInput.trim();
    const code: string = rawCode.toUpperCase();
    if (!code) return;

    const match: PosProduct | undefined = this.productsCatalog.find(
      (p: PosProduct): boolean => 
        p.sku.toUpperCase() === code || p.barcode?.toUpperCase() === code || p.id.toUpperCase() === code,
    );
    if (match) {
      this.addProductToCart(match);
      this.barcodeInput = String();
      return;
    }

    this.jewelleryService.getJewelleryItemByBarcode(rawCode).subscribe({
      next: (ji: JewelleryItemResponse): void => {
        if (ji.status !== 'InStock') {
          alert(`"${ji.productName}" can't be sold. Its status is ${ji.status}.`);
          return;
        }
        if (!this.isInDollars(ji)) {
          alert(`"${ji.productName}" can't be sold here. It is priced in ${ji.currencyCode}.`);
          return;
        }
        const mapped: PosProduct = this.mapJewelleryItemToPosProduct(ji);
        this.productsCatalog = [mapped, ...this.productsCatalog];
        this.addProductToCart(mapped);
        this.barcodeInput = String();
        this.cd.detectChanges();
      },
      error: (): void => {
        alert(`Product SKU / Barcode "${code}" not found in catalog.`);
      },
    });
  }

  /**
   * Adds product to active checkout register cart.
   * @param product The product item to add.
   */
  public addProductToCart(product: PosProduct): void {
    const existing: RegisterItem | undefined = this.cartItems.find((item: RegisterItem): boolean => item.product.id === product.id);
    if (product.jewelleryItemId && this.isParked(product.id)) {
      alert(`"${product.name}" is a single piece and is already in a parked sale.`);
      return;
    }
    if (existing) {
      if (!product.jewelleryItemId) existing.quantity += 1;
    } else {
      this.cartItems.push({ product, quantity: 1, discount: 0 });
    }
    this.cashTendered = this.getSubtotal();
    this.cashSplitPaid = Math.floor(this.getSubtotal() / 2);
  }

  /**
   * Checks whether a product is in a parked sale.
   * @param productId The product ID.
   * @returns `true` if a parked sale contains it.
   */
  private isParked(productId: string): boolean {
    return this.parkedOrders.some((order: ParkedOrder): boolean =>
      order.items.some((item: RegisterItem): boolean => item.product.id === productId),
    );
  }

  /**
   * Removes item from checkout register cart.
   * @param productId The ID of the item to remove.
   */
  public removeCartItem(productId: string): void {
    this.cartItems = this.cartItems.filter((item: RegisterItem): boolean => item.product.id !== productId);
    this.cashTendered = this.getSubtotal();
  }

  /**
   * Updates item quantity in the cart.
   * @param productId Target product ID.
   * @param change Quantity adjustment (+1 or -1).
   */
  public updateQuantity(productId: string, change: number): void {
    const match: RegisterItem | undefined = this.cartItems.find((item: RegisterItem): boolean => item.product.id === productId);
    if (match && !(change > 0 && match.product.jewelleryItemId)) {
      match.quantity += change;
      if (match.quantity <= 0) {
        this.removeCartItem(productId);
      }
      this.applyItemDiscount(productId, match.discount);
    }
    this.cashTendered = this.getSubtotal();
  }

  /**
   * Updates discount for a cart item.
   * @param productId Target product ID.
   * @param discount Discount value in rupees.
   */
  public applyItemDiscount(productId: string, discount: number): void {
    const match: RegisterItem | undefined = this.cartItems.find((item: RegisterItem): boolean => item.product.id === productId);
    if (match) {
      const lineTotal: number = match.product.price * match.quantity;
      match.discount = Math.min(Math.max(0, discount || 0), lineTotal);
    }
    this.cashTendered = this.getSubtotal();
  }

  /**
   * Quick tender shortcuts for cash payment.
   * @param amount Denomination.
   */
  public setQuickTender(amount: number): void {
    this.cashTendered = amount;
  }

  /**
   * Calculates subtotal of register cart.
   * @returns Total amount.
   */
  public getSubtotal(): number {
    const rawTotal: number = this.cartItems.reduce((acc: number, item: RegisterItem): number => {
      const price: number = item.product.price * item.quantity;
      return acc + (price - (item.discount || 0));
    }, 0);

    const pointsDiscount: number = Math.min(this.loyaltyPointsToRedeem * LOYALTY_POINT_VALUE, rawTotal);
    return toMoney(Math.max(0, rawTotal - pointsDiscount));
  }

  /**
   * Calculates the GST included in the total.
   * @returns Calculated tax amount.
   */
  public getTaxAmount(): number {
    return includedGst(this.getSubtotal());
  }

  /**
   * Explains why the entered payment can't complete the sale.
   * @returns The reason, or `null` if the payment covers the total.
   */
  public get paymentProblem(): string | null {
    const total: number = this.getSubtotal();
    if (this.paymentMethod === 'Cash' && (this.cashTendered || 0) < total) {
      return `${formatMoney(total - (this.cashTendered || 0))} still to pay.`;
    }
    if (this.paymentMethod === 'Split') {
      const cash: number = this.cashSplitPaid || 0;
      if (cash < 0 || cash > total) {
        return `The cash part must be between $0 and ${formatMoney(total)}.`;
      }
    }
    return null;
  }

  /**
   * Calculates change due to customer.
   * @returns Change amount.
   */
  public getChangeDue(): number {
    if (this.paymentMethod === 'Cash' && this.cashTendered > this.getSubtotal()) {
      return toMoney(this.cashTendered - this.getSubtotal());
    }
    return 0;
  }

  /**
   * Parks the current cart to serve another customer.
   */
  public parkCurrentCart(): void {
    if (this.cartItems.length === 0) return;

    const order: ParkedOrder = {
      id: `PARK-${Date.now()}`,
      customerName: this.selectedCustomer,
      items: [...this.cartItems],
      subtotal: this.getSubtotal(),
      parkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    this.records = this.posData.change((records: PosRecords): void => {
      records.parkedOrders.push(order);
    });

    this.cartItems = [];
    this.selectedCustomer = 'Walk-in Customer';
  }

  /**
   * Resumes a previously parked transaction. A sale already in progress is parked first.
   * @param parked Order to resume.
   */
  public resumeParkedOrder(parked: ParkedOrder): void {
    let found: boolean = false;
    this.records = this.posData.change((records: PosRecords): void => {
      const rest: ParkedOrder[] = records.parkedOrders.filter(
        (p: ParkedOrder): boolean => p.id !== parked.id,
      );
      found = rest.length < records.parkedOrders.length;
      records.parkedOrders = rest;
    });
    if (!found) {
      alert('This sale was already resumed in another window.');
      return;
    }
    this.parkCurrentCart();
    this.cartItems = [...parked.items];
    this.selectedCustomer = parked.customerName;
    this.cashTendered = this.getSubtotal();
    this.cashSplitPaid = Math.floor(this.getSubtotal() / 2);
    this.activeTab = 'terminal';
  }

  /**
   * Completes the sale. API products are sold through an order; if that fails,
   * nothing is sold. Demo products are only recorded on this device.
   */
  public processCheckout(): void {
    if (this.savingSale || this.getSubtotal() <= 0 || this.paymentProblem) return;
    this.saleError = null;

    if (this.isLive) {
      this.sellThroughApi();
    } else if (this.takeDemoPieces()) {
      this.completeSale();
    }
  }

  /**
   * Sells the cart through the orders API.
   */
  private sellThroughApi(): void {
    if (!this.storeId) {
      this.saleError = 'Choose the store this register belongs to.';
      return;
    }
    const total: number = this.getSubtotal();
    const payment: string =
      this.paymentMethod === 'Split'
        ? `Paid ${formatMoney(this.cashSplitPaid || 0)} in cash and the rest by card.`
        : `Paid by ${this.paymentMethod}.`;
    const customer: CustomerResponse | undefined = this.customers.find(
      (c: CustomerResponse): boolean => this.customerLabel(c) === this.selectedCustomer,
    );
    this.savingSale = true;
    this.storeOrders
      .sellAtRegister(
        {
          storeLocationId: this.storeId,
          customerId: customer?.id,
          items: this.cartItems.map(({ product, quantity }: RegisterItem) => ({
            productVariantId: product.productVariantId,
            jewelleryItemId: product.jewelleryItemId,
            quantity,
          })),
          notes: payment,
        },
        total,
      )
      .subscribe({
        next: (order: OrderResponse): void => {
          this.savingSale = false;
          this.takeFromStock();
          this.completeSale(order.orderNumber);
          this.cd.detectChanges();
        },
        error: (err: unknown): void => {
          console.error('[PosTerminal] Could not complete the sale:', err);
          this.savingSale = false;
          const reason: string =
            err instanceof PriceChangedError
              ? 'A price has changed. Reload the page and scan the items again.'
              : apiErrorMessage(err, 'Check the connection and try again.');
          this.saleError = `Sale not completed. ${reason}`;
          this.cd.detectChanges();
        },
      });
  }

  /**
   * Takes the sold items out of the stock shown here.
   */
  private takeFromStock(): void {
    for (const { product, quantity } of this.cartItems) {
      const shown: PosProduct | undefined = this.productsCatalog.find(
        (p: PosProduct): boolean => p.id === product.id,
      );
      if (shown?.stockByStore && this.storeId) {
        shown.stock -= quantity;
        shown.stockByStore[this.storeId] = shown.stock;
      }
    }
    this.removePieces();
  }

  /**
   * Takes sold jewellery pieces off the product list.
   */
  private removePieces(): void {
    this.productsCatalog = this.productsCatalog.filter(
      (p: PosProduct): boolean =>
        !p.jewelleryItemId || !this.cartItems.some((item: RegisterItem): boolean => item.product.id === p.id),
    );
  }

  /**
   * Marks the demo jewellery in the cart as sold.
   *
   * @returns `false` if another window has already sold one of the pieces.
   */
  private takeDemoPieces(): boolean {
    const pieces: PosProduct[] = this.cartItems
      .map((item: RegisterItem): PosProduct => item.product)
      .filter((product: PosProduct): boolean => !!product.jewelleryItemId);
    let sold: PosProduct[] = [];
    this.records = this.posData.change((records: PosRecords): void => {
      sold = pieces.filter((p: PosProduct): boolean => records.soldDemoPieces.includes(p.jewelleryItemId!));
      if (sold.length === 0) {
        records.soldDemoPieces.push(...pieces.map((p: PosProduct): number => p.jewelleryItemId!));
      }
    });
    if (sold.length > 0) {
      const names: string = sold.map((p: PosProduct): string => `${p.name} [${p.sku}]`).join(', ');
      this.saleError = `Sale not completed: ${names} was already sold.`;
      return false;
    }
    this.removePieces();
    return true;
  }

  /**
   * Names a customer in the list.
   *
   * @param customer The customer.
   * @returns Name and phone number.
   */
  public customerLabel(customer: CustomerResponse): string {
    return [customer.fullName, customer.phone].filter(Boolean).join(' · ');
  }

  /**
   * Records the sale and shows its receipt.
   * @param orderNumber Number of the API's order. Leave it out for a demo sale.
   */
  private completeSale(orderNumber?: string): void {
    const total: number = this.getSubtotal();
    const saleRecord: CompletedSaleItem = {
      id: String(),
      invoice: String(),
      customerName: this.selectedCustomer,
      total,
      paymentMethod: this.paymentMethod,
      taxAmount: this.getTaxAmount(),
      cashAmount: this.getCashReceived(total),
      items: [...this.cartItems],
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    this.records = this.posData.change((records: PosRecords): void => {
      saleRecord.id = (records.sales.length + 1).toString();
      saleRecord.invoice =
        orderNumber ??
        nextNumber(
          'INV',
          records.sales.map((s: CompletedSaleItem): string => s.invoice),
        );
      records.sales.unshift(saleRecord);
    });
    this.completedInvoice = saleRecord.invoice;
    this.receiptToPrint = saleRecord;
    this.checkoutComplete = true;
  }

  /**
   * Cash that stays in the drawer after a sale.
   * @param total Sale total.
   * @returns Cash amount.
   */
  private getCashReceived(total: number): number {
    if (this.paymentMethod === 'Cash') return total;
    return this.paymentMethod === 'Split' ? this.cashSplitPaid || 0 : 0;
  }

  /**
   * Cash paid out for a refund. A split sale is refunded in cash first, up to
   * the cash that was paid; the rest goes back to the card or UPI.
   * @param sale The original sale.
   * @param refund Refund amount.
   * @returns Cash amount.
   */
  private getCashRefund(sale: CompletedSaleItem, refund: number): number {
    if (this.returnRefundType !== 'Original Payment') return 0;
    const alreadyRefunded: number = this.returnsHistory
      .filter((r: ReturnItemRecord): boolean => r.originalInvoice === sale.invoice)
      .reduce((sum: number, r: ReturnItemRecord): number => sum + r.cashRefund, 0);
    return toMoney(Math.min(refund, Math.max(0, sale.cashAmount - alreadyRefunded)));
  }

  /**
   * Reprints historical receipt.
   * @param sale Completed sale item.
   */
  public openReceipt(sale: CompletedSaleItem): void {
    this.receiptToPrint = sale;
    this.isReprint = true;
    this.checkoutComplete = true;
  }

  /**
   * Closes the receipt. Only a sale that was just completed clears the cart.
   */
  public closeReceipt(): void {
    if (this.isReprint) {
      this.isReprint = false;
      this.checkoutComplete = false;
      this.receiptToPrint = null;
    } else {
      this.nextTransaction();
    }
  }

  /**
   * Searches past invoice for processing returns.
   */
  public searchInvoiceForReturn(): void {
    // Another window may have sold or refunded something.
    this.records = this.posData.current();
    const query: string = this.returnSearchInvoice.trim().toUpperCase();
    const match: CompletedSaleItem | undefined = this.salesHistory.find(
      (s: CompletedSaleItem): boolean => s.invoice === query
    );

    if (match) {
      this.foundSaleForReturn = match;
      this.selectedItemToReturn = match.items[0] || null;
      this.returnQuantity = 1;
      this.returnSuccessMessage = null;
    } else {
      alert(`Invoice "${query}" not found in sales registry.`);
    }
  }

  /**
   * How many of the selected item were already returned.
   * @returns Returned quantity.
   */
  private get returnedQuantity(): number {
    return this.returnsHistory
      .filter(
        (r: ReturnItemRecord): boolean =>
          r.originalInvoice === this.foundSaleForReturn?.invoice &&
          r.sku === this.selectedItemToReturn?.product.sku,
      )
      .reduce((sum: number, r: ReturnItemRecord): number => sum + r.quantity, 0);
  }

  /**
   * How many of the selected item can still be returned.
   * @returns Remaining quantity.
   */
  public get returnableQuantity(): number {
    return Math.max(0, (this.selectedItemToReturn?.quantity ?? 0) - this.returnedQuantity);
  }

  /**
   * Refund for the chosen quantity, based on what was paid after discounts.
   * @returns Refund amount, or 0 if the quantity can't be returned.
   */
  public get refundAmount(): number {
    const quantity: number = this.returnQuantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > this.returnableQuantity) return 0;
    // The difference of running totals, so partial refunds add up exactly.
    const before: number = this.returnedQuantity;
    return toMoney(this.paidFor(before + quantity) - this.paidFor(before));
  }

  /**
   * Amount paid for a number of units of the selected item.
   * @param quantity Number of units.
   * @returns Amount after line discounts and any discount on the whole sale.
   */
  private paidFor(quantity: number): number {
    const sale: CompletedSaleItem | null = this.foundSaleForReturn;
    const line: RegisterItem | null = this.selectedItemToReturn;
    if (!sale || !line) return 0;

    const lineTotal: (item: RegisterItem) => number = (item: RegisterItem): number =>
      item.product.price * item.quantity - (item.discount || 0);
    const allLines: number = sale.items.reduce(
      (sum: number, item: RegisterItem): number => sum + lineTotal(item),
      0,
    );
    if (allLines <= 0) return 0;
    return toMoney(((lineTotal(line) * sale.total) / allLines) * (quantity / line.quantity));
  }

  /**
   * Refunds the selected item once a manager's or admin's PIN is confirmed.
   */
  public processItemReturn(): void {
    if (this.savingReturn || !this.foundSaleForReturn || !this.canReturnQuantity()) return;

    this.savingReturn = true;
    this.demoUsers.findByPin(this.enteredPin).subscribe({
      next: (approver: DemoUser | null): void => {
        this.savingReturn = false;
        if (approver) {
          this.recordReturn(approver.name);
        } else {
          alert('Invalid Manager Override PIN. Please ask supervisor.');
        }
        this.enteredPin = String();
        this.cd.detectChanges();
      },
      error: (): void => {
        this.savingReturn = false;
        alert('The PIN could not be checked. Please try again.');
        this.cd.detectChanges();
      },
    });
  }

  /**
   * Checks the return quantity against the latest records and explains a problem.
   * @returns `true` if the quantity can be returned.
   */
  private canReturnQuantity(): boolean {
    this.records = this.posData.current();
    const quantity: number = this.returnQuantity;
    if (Number.isInteger(quantity) && quantity >= 1 && quantity <= this.returnableQuantity) return true;
    alert(`You can return up to ${this.returnableQuantity} of this item.`);
    return false;
  }

  /**
   * Records an approved refund.
   * @param approvedBy Name of the person whose PIN was used.
   */
  private recordReturn(approvedBy: string): void {
    const sale: CompletedSaleItem | null = this.foundSaleForReturn;
    const line: RegisterItem | null = this.selectedItemToReturn;
    if (!sale || !line || !this.canReturnQuantity()) return;

    const refundValue: number = this.refundAmount;
    const record: ReturnItemRecord = {
      id: String(),
      returnId: String(),
      originalInvoice: sale.invoice,
      customerName: sale.customerName,
      productName: line.product.name,
      sku: line.product.sku,
      quantity: this.returnQuantity,
      refundAmount: refundValue,
      cashRefund: this.getCashRefund(sale, refundValue),
      reason: this.returnReason,
      refundType: this.returnRefundType,
      approvedBy,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
    };
    this.records = this.posData.change((records: PosRecords): void => {
      record.id = (records.returns.length + 1).toString();
      record.returnId = nextNumber(
        'RET',
        records.returns.map((r: ReturnItemRecord): string => r.returnId),
      );
      records.returns.unshift(record);
    });

    this.returnSuccessMessage = `Return processed successfully! Voucher/Refund ID: ${record.returnId} (Amount: ${formatMoney(refundValue)}), approved by ${approvedBy}.`;
    if (this.returnRefundType === 'Original Payment') {
      const cash: number = record.cashRefund;
      this.returnSuccessMessage += ` Give ${formatMoney(cash)} in cash and ${formatMoney(refundValue - cash)} to the card or UPI.`;
    }
    this.returnQuantity = 1;
  }

  /**
   * Adds petty cash float entry.
   */
  public addFloatEntry(): void {
    if (this.newFloatAmount > 0) {
      const entry: CashFloatEntry = {
        id: Date.now().toString(),
        type: this.newFloatType,
        amount: this.newFloatAmount,
        reason: this.newFloatReason,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      this.records = this.posData.change((records: PosRecords): void => {
        records.floatEntries.unshift(entry);
      });
      this.newFloatAmount = 50;
    }
  }

  /**
   * Closes the shift. The cash in the drawer becomes the next opening float.
   */
  public startNewShift(): void {
    this.records = this.posData.current();
    const cash: number = this.totalCashInDrawer;
    if (!confirm(`Close this shift and start the next one with ${formatMoney(cash)} in the drawer?`)) {
      return;
    }
    this.records = this.posData.change((records: PosRecords): void => {
      records.shiftOpeningFloat = cash;
      records.floatEntries = [];
      records.sales.forEach((s: CompletedSaleItem): void => void (s.shiftClosed = true));
      records.returns.forEach((r: ReturnItemRecord): void => void (r.shiftClosed = true));
    });
  }

  /**
   * Resets active register cart for next checkout transaction.
   */
  public nextTransaction(): void {
    this.cartItems = [];
    this.saleError = null;
    this.couponCode = String();
    this.selectedCustomer = 'Walk-in Customer';
    this.paymentMethod = 'Cash';
    this.checkoutComplete = false;
    this.receiptToPrint = null;
    this.cashTendered = 0;
    this.cashSplitPaid = 0;
    this.cardSplitPaid = 0;
    this.upiSplitPaid = 0;
    this.loyaltyPointsToRedeem = 0;
  }
}
