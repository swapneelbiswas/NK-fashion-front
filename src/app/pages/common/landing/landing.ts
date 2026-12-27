import { NgTemplateOutlet } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { catchError, concat, forkJoin, map, Observable, of, Subscription, toArray } from 'rxjs';
import { environment } from '@env/environment';
import {
  CategoryResponse,
  JewelleryItemResponse,
  JewelleryItemStatus,
  MetalRateResponse,
  PRODUCT_TYPE_LABELS,
  ProductResponse,
  ProductType,
  ProductVariantResponse,
} from '@models/nk-fashion.model';
import { DeliveryDetails, NewShopOrder, ShopOrder } from '@models/order.model';
import { AuthStateService } from '@services/auth/auth-state';
import { CategoryService } from '@services/category/category.service';
import { HealthCheckService, HealthStatus } from '@services/health/health-check.service';
import { JewelleryService } from '@services/jewellery/jewellery.service';
import { MetalService } from '@services/metal/metal.service';
import { OrderService } from '@services/order/order.service';
import { ProductService } from '@services/product/product.service';
import { MoneyPipe, STORE_CURRENCY, toMoney } from '@utils/money';

interface Product {
  id: string;
  name: string;
  category: string;
  brand: string;
  /** 0 when the product has no price yet, so it can't be bought. */
  price: number;
  currencyCode?: string;
  sku: string;
  rating: number;
  reviewCount: number;
  primaryImage: string;
  secondaryImage: string;
  description: string;
  productType?: ProductType;
  categoryIds?: number[];
  isFeatured?: boolean;
  /** A single tracked piece: at most one can be bought. */
  isUnique?: boolean;
  variants?: ProductVariantResponse[];
}

/** Total of the bag in one currency. */
interface CartTotal {
  currency: string;
  amount: number;
}

interface CartItem {
  product: Product;
  quantity: number;
}

export type InfoModalType = 'shipping' | 'returns' | 'stores' | 'silk' | null;

/** A titled row of products on the home page. */
interface ProductCollection {
  name: string;
  products: Product[];
}

const ART: string = '/assets/images/store/';

/** Products shown per collection before "View all". */
const COLLECTION_SIZE: number = 10;

/** Categories in the menu when the API has none. */
const DEFAULT_CATEGORIES: string[] = ['Sarees', 'Men', 'Couple Sets', 'Blouses', 'Jewellery'];

const JEWELLERY_ART: string[] = ['jewel-gold', 'jewel-green', 'jewel-pearl', 'jewel-sapphire'];

/**
 * Placeholder artwork by garment, used because API products have no photos yet.
 * The first entry whose pattern matches the product's name or category wins.
 */
const PRODUCT_ART: Array<{ match: RegExp; images: string[] }> = [
  { match: /couple|family/i, images: ['couple-red', 'couple-teal', 'couple-gold', 'couple-blue'] },
  { match: /jewel|necklace|earring|ring\b|bangle|bracelet|pendant/i, images: JEWELLERY_ART },
  { match: /blouse/i, images: ['blouse-zari', 'blouse-green', 'blouse-gold', 'blouse-ivory'] },
  { match: /polo|t-?shirt/i, images: ['polo-lavender'] },
  {
    match: /\bmen|kurta|dhoti|punjabi|panjabi|groom/i,
    images: ['kurta-silk', 'kurta-royal', 'kurta-tussar', 'kurta-ivory'],
  },
  {
    match: /./,
    images: ['saree-hakoba', 'saree-gorod', 'saree-jamdani', 'saree-cotton', 'saree-tussar'],
  },
];

/**
 * Component representing the main landing page for the NK Fashions storefront.
 * Connects to the NK Fashion REST API for products, variants, categories, metal rates,
 * and jewellery items, with graceful fallback to demo storefront data when offline.
 */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [MoneyPipe, NgTemplateOutlet, RouterModule, FormsModule],
  templateUrl: './landing.html',
  styleUrls: ['./landing.scss'],
})
export class Landing implements OnInit, OnDestroy {
  public products: Product[] = [];
  public apiCategories: CategoryResponse[] = [];
  public flatCategories: CategoryResponse[] = [];
  public navCategories: string[] = DEFAULT_CATEGORIES;
  public collections: ProductCollection[] = [];
  public activeMetalRates: MetalRateResponse[] = [];
  public jewelleryItems: JewelleryItemResponse[] = [];
  public cartItems: CartItem[] = [];

  // UI State
  public activeHeroSlide: number = 0;
  public showCartDrawer: boolean = false;

  // Checkout
  /** False where orders can't reach the store yet, so none are taken. */
  public readonly canOrder: boolean = environment.mock_data;
  public showCheckout: boolean = false;
  public placingOrder: boolean = false;
  public checkoutError: string | null = null;
  public placedOrders: ShopOrder[] = [];
  public delivery: DeliveryDetails = { name: String(), phone: String(), address: String() };
  public showAccountDropdown: boolean = false;
  public showMobileMenu: boolean = false;
  public showSearch: boolean = false;
  public selectedCategory: string = 'All';
  public selectedProductType: ProductType | null = null;
  public searchQuery: string = String();
  public catalogLoading: boolean = false;
  public isLiveApiCatalog: boolean = false;

  // Footer & Modal State
  public activeModal: InfoModalType = null;
  public newsletterEmail: string | null = null;
  public newsletterSuccess: boolean = false;
  public newsletterError: string | null = null;

  // API Health Check
  public healthStatus: HealthStatus | null = null;
  public healthLoading: boolean = true;
  public healthError: boolean = false;
  private healthSub?: Subscription;
  private catalogSub?: Subscription;
  private heroTimerId?: ReturnType<typeof setInterval>;

  public readonly productTypeOptions: Array<{ label: string; value: ProductType | null }> = [
    { label: 'All Types', value: null },
    { label: PRODUCT_TYPE_LABELS[ProductType.Clothing], value: ProductType.Clothing },
    { label: PRODUCT_TYPE_LABELS[ProductType.Jewellery], value: ProductType.Jewellery },
    { label: PRODUCT_TYPE_LABELS[ProductType.Accessories], value: ProductType.Accessories },
  ];

  public readonly announcements: Array<{ title: string; text: string; modal: InfoModalType }> = [
    { title: 'Worldwide shipping', text: 'Express and tracked delivery', modal: 'shipping' },
    { title: 'Silk Mark certified', text: 'Our promise of pure silk', modal: 'silk' },
    { title: 'Easy returns', text: '14-day exchange guarantee', modal: 'returns' },
  ];

  public readonly heroSlides: Array<{
    image: string;
    subtitle: string;
    title: string;
    description: string;
    category: string;
  }> = [
    {
      image: `${ART}hero-saree.svg`,
      subtitle: 'Silk Mark certified',
      title: 'Handcrafted Heritage Sarees',
      description: 'Pure Gorod and Tussar silks, hand-embroidered by regional artisans.',
      category: 'Saree',
    },
    {
      image: `${ART}hero-couple.svg`,
      subtitle: 'NK Fashions exclusive',
      title: 'The Royal Couple Collection',
      description: 'Matching sarees and kurtas in fine silks and traditional styles.',
      category: 'Couple',
    },
    {
      image: `${ART}hero-kurta.svg`,
      subtitle: 'New arrivals',
      title: 'Dhoti-Kurtas for the Groom',
      description: 'Readymade pleated dhotis paired with designer wedding kurtas.',
      category: 'Men',
    },
  ];

  public readonly collectionTiles: Array<{
    image: string;
    title: string;
    text: string;
    category: string;
  }> = [
    {
      image: `${ART}hero-saree.svg`,
      title: 'Saree Collection',
      text: 'Daily wear, party wear and wedding sarees',
      category: 'Saree',
    },
    {
      image: `${ART}hero-kurta.svg`,
      title: "Men's Ethnic Collection",
      text: 'Kurtas, dhotis and wedding sets',
      category: 'Men',
    },
  ];

  public readonly roles: Array<{
    label: string;
    link: string;
    description: string;
  }> = [
    {
      label: 'System Admin Portal',
      link: '/admin',
      description: 'Manage catalogs, stores, staff accounts, and security logs.',
    },
    {
      label: 'Store Manager Portal',
      link: '/manager',
      description: 'View sales metrics, local inventories, and stock transfers.',
    },
    {
      label: 'POS Cashier Terminal',
      link: '/cashier',
      description: 'Fast cashier interface, barcode scanner inputs, and checkout.',
    },
    {
      label: 'Customer Boutique Lounge',
      link: '/customer',
      description: 'Track your personal purchases, wishlists, and boutique membership perks.',
    },
  ];

  constructor(
    private readonly http: HttpClient,
    private readonly healthCheckService: HealthCheckService,
    private readonly productService: ProductService,
    private readonly categoryService: CategoryService,
    private readonly metalService: MetalService,
    private readonly jewelleryService: JewelleryService,
    private readonly cd: ChangeDetectorRef,
    private readonly orderService: OrderService,
    private readonly authState: AuthStateService,
  ) {}

  /**
   * Initializes the component by loading live API catalog data, setting up the hero carousel timer,
   * and checking the backend API health status.
   */
  public ngOnInit(): void {
    this.loadStorefrontCatalog();

    this.heroTimerId = setInterval((): void => {
      this.nextHeroSlide();
      this.cd.detectChanges();
    }, 6000);

    this.checkHealth();
  }

  /**
   * Cleans up active subscriptions and timers on component destroy.
   */
  public ngOnDestroy(): void {
    this.healthSub?.unsubscribe();
    this.catalogSub?.unsubscribe();
    if (this.heroTimerId) {
      clearInterval(this.heroTimerId);
    }
  }

  /**
   * Loads products, categories, metal rates, and in-stock jewellery items from the API.
   * Falls back to simulated storefront JSON if the API is offline or returns no products.
   */
  public loadStorefrontCatalog(): void {
    this.catalogLoading = true;
    this.cd.detectChanges();

    this.catalogSub?.unsubscribe();
    this.catalogSub = forkJoin({
      products: this.productService.getProducts({ isActive: true }).pipe(catchError(() => of(null))),
      categories: this.categoryService.getActiveCategoryTree().pipe(catchError(() => of([]))),
      rates: this.metalService.getMetalRates().pipe(catchError(() => of([]))),
      jewellery: this.jewelleryService
        .getJewelleryItems({ status: JewelleryItemStatus.InStock, page: 1, pageSize: 12 })
        .pipe(catchError(() => of(null))),
    }).subscribe({
      next: (res: {
        products: ProductResponse[] | null;
        categories: CategoryResponse[];
        rates: MetalRateResponse[];
        jewellery: { items: JewelleryItemResponse[] } | null;
      }): void => {
        this.apiCategories = res.categories;
        this.flatCategories = this.flattenCategories(res.categories);
        if (res.categories.length > 0) {
          this.navCategories = res.categories.map((c: CategoryResponse): string => c.name);
        }
        this.activeMetalRates = res.rates.filter((r: MetalRateResponse): boolean => !r.effectiveToUtc);
        this.jewelleryItems = (res.jewellery?.items ?? []).filter(
          (item: JewelleryItemResponse): boolean => !this.orderService.isOrdered(item.barcode),
        );

        if (res.products && res.products.length > 0) {
          this.isLiveApiCatalog = true;
          this.hydrateProductsWithVariants(res.products);
        } else {
          this.isLiveApiCatalog = false;
          this.loadFallbackProducts();
        }
      },
      error: (): void => {
        this.isLiveApiCatalog = false;
        this.loadFallbackProducts();
      },
    });
  }

  /**
   * Fetches variants for each live API product to populate prices and SKUs.
   *
   * @param apiProducts Active products returned by GET /api/products.
   */
  private hydrateProductsWithVariants(apiProducts: ProductResponse[]): void {
    const variantCalls: Array<Observable<ProductVariantResponse[]>> = apiProducts.map(
      (p: ProductResponse): Observable<ProductVariantResponse[]> =>
        this.productService.getProductVariants(p.id).pipe(catchError(() => of([]))),
    );

    forkJoin(variantCalls)
      .pipe(
        map((variantsList: ProductVariantResponse[][]): Product[] =>
          apiProducts.map((p: ProductResponse, idx: number): Product => {
            const variants: ProductVariantResponse[] = variantsList[idx].filter(
              (v: ProductVariantResponse): boolean => v.isActive,
            );
            const primaryVariant: ProductVariantResponse | undefined =
              variants.find((v: ProductVariantResponse): boolean => v.price > 0) ?? variants[0];
            const primaryCategory: string =
              p.categories && p.categories.length > 0
                ? p.categories[0].name
                : PRODUCT_TYPE_LABELS[p.productType] || 'Collection';
            const image: string = this.placeholderImage(`${p.name} ${primaryCategory}`, idx);

            return {
              id: p.id.toString(),
              name: p.name,
              category: primaryCategory,
              brand: p.brand || 'NK Fashions',
              price: primaryVariant?.price ?? 0,
              currencyCode: STORE_CURRENCY,
              sku: primaryVariant?.sku ?? p.slug,
              rating: 5,
              reviewCount: variants.length > 0 ? variants.length * 4 : 8,
              primaryImage: image,
              secondaryImage: image,
              description: p.description || 'Crafted with NK Fashions heritage standards.',
              productType: p.productType,
              categoryIds: p.categories.map((c: { id: number }): number => c.id),
              isFeatured: p.isFeatured,
              variants,
            };
          }),
        ),
      )
      .subscribe({
        next: (mapped: Product[]): void => {
          this.setProducts(mapped);
          this.catalogLoading = false;
          this.cd.detectChanges();
        },
        error: (): void => {
          this.catalogLoading = false;
          this.loadFallbackProducts();
        },
      });
  }

  /**
   * Loads simulated products JSON when the live API is unavailable or empty.
   */
  private loadFallbackProducts(): void {
    this.http.get<Product[]>('/assets/data/products.json').subscribe({
      next: (data: Product[]): void => {
        this.setProducts(data);
        this.catalogLoading = false;
        this.cd.detectChanges();
      },
      error: (err: unknown): void => {
        console.error('Failed to load simulated products:', err);
        this.catalogLoading = false;
        this.cd.detectChanges();
      },
    });
  }

  /**
   * Stores the catalogue and groups it into one collection per category.
   *
   * @param products Products to show.
   */
  private setProducts(products: Product[]): void {
    this.products = products;
    const groups: Map<string, Product[]> = new Map();
    for (const product of products) {
      groups.set(product.category, [...(groups.get(product.category) ?? []), product]);
    }
    this.collections = [...groups].map(
      ([name, items]: [string, Product[]]): ProductCollection => ({
        name,
        products: items.slice(0, COLLECTION_SIZE),
      }),
    );
  }

  /**
   * Picks placeholder artwork that suits a product.
   *
   * @param text Product name and category.
   * @param index Varies the artwork between similar products.
   * @returns Image path.
   */
  private placeholderImage(text: string, index: number): string {
    const images: string[] =
      PRODUCT_ART.find((art: { match: RegExp }): boolean => art.match.test(text))?.images ?? [];
    return `${ART}${images[index % images.length]}.svg`;
  }

  /**
   * Picks placeholder artwork for a tracked jewellery item.
   *
   * @param id Jewellery item identifier.
   * @returns Image path.
   */
  public jewelleryImage(id: number): string {
    return `${ART}${JEWELLERY_ART[id % JEWELLERY_ART.length]}.svg`;
  }

  /**
   * Currency of a product's price.
   *
   * @param product The product.
   * @returns Currency code. Australian dollars unless the product names another.
   */
  public currencyOf(product: Product): string {
    return product.currencyCode ?? STORE_CURRENCY;
  }

  /**
   * Flattens a nested category tree into a single selectable list.
   *
   * @param tree Nested category array.
   * @returns Flattened category array.
   */
  private flattenCategories(tree: CategoryResponse[]): CategoryResponse[] {
    const result: CategoryResponse[] = [];
    for (const node of tree) {
      result.push(node);
      if (node.subCategories && node.subCategories.length > 0) {
        result.push(...this.flattenCategories(node.subCategories));
      }
    }
    return result;
  }

  /**
   * Whether the catalogue shows filtered results instead of the collections.
   *
   * @returns `true` when a category, type or search is active.
   */
  public get isFiltered(): boolean {
    return (
      this.selectedCategory !== 'All' ||
      this.selectedProductType !== null ||
      this.searchQuery.trim().length > 0
    );
  }

  /**
   * Clears the category, type and search filters.
   */
  public clearFilters(): void {
    this.selectedCategory = 'All';
    this.selectedProductType = null;
    this.searchQuery = String();
  }

  /**
   * Clears the filters and returns to the top of the page.
   */
  public goHome(): void {
    this.clearFilters();
    this.showMobileMenu = false;
    this.scrollTo('page-top');
  }

  /**
   * Shows or hides the search field, clearing the search when it closes.
   */
  public toggleSearch(): void {
    this.showSearch = !this.showSearch;
    this.searchQuery = String();
    this.cd.detectChanges();
    document.getElementById('store-search')?.focus();
  }

  /**
   * Filters catalog by ProductType enum value.
   *
   * @param productType Target ProductType or null for all.
   */
  public selectProductType(productType: ProductType | null): void {
    this.selectedProductType = productType;
  }

  /**
   * Returns products filtered by category, productType, and search query.
   *
   * @returns List of filtered products.
   */
  public getFilteredProducts(): Product[] {
    const query: string = this.searchQuery.trim().toLowerCase();
    const categoryIds: number[] = this.selectedCategoryIds();

    return this.products.filter((p: Product): boolean => {
      const matchesCategory: boolean =
        this.selectedCategory === 'All' ||
        this.hasWord(p.category, this.selectedCategory) ||
        (p.categoryIds ?? []).some((id: number): boolean => categoryIds.includes(id));

      const matchesType: boolean =
        this.selectedProductType === null ||
        p.productType === this.selectedProductType ||
        (this.selectedProductType === ProductType.Jewellery &&
          p.category.toLowerCase().includes('jewel'));

      const matchesQuery: boolean =
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.brand.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query);

      return matchesCategory && matchesType && matchesQuery;
    });
  }

  /**
   * Checks whether a word in the text starts with the given term, so "Saree"
   * finds "Sarees" but "Men" doesn't find "Women".
   *
   * @param text Text to look in.
   * @param term Term to look for.
   * @returns `true` if found.
   */
  private hasWord(text: string, term: string): boolean {
    return ` ${text.toLowerCase()}`.includes(` ${term.toLowerCase()}`);
  }

  /**
   * IDs of the selected category and everything below it, so that choosing a
   * parent category also finds products filed under its subcategories.
   *
   * @returns Category IDs, or an empty list if the API doesn't know the category.
   */
  private selectedCategoryIds(): number[] {
    const selected: CategoryResponse | undefined = this.flatCategories.find(
      (c: CategoryResponse): boolean => c.name === this.selectedCategory,
    );
    return selected
      ? this.flattenCategories([selected]).map((c: CategoryResponse): number => c.id)
      : [];
  }

  /**
   * Calls the health check API and updates the health status state.
   */
  public checkHealth(): void {
    this.healthLoading = true;
    this.healthError = false;
    this.healthSub = this.healthCheckService.getHealth().subscribe({
      next: (data: HealthStatus): void => {
        this.healthStatus = data;
        this.healthLoading = false;
        this.cd.detectChanges();
      },
      error: (): void => {
        this.healthError = true;
        this.healthLoading = false;
        this.cd.detectChanges();
      },
    });
  }

  /**
   * Changes the active hero carousel slide to the next one.
   */
  public nextHeroSlide(): void {
    this.activeHeroSlide = (this.activeHeroSlide + 1) % this.heroSlides.length;
  }

  /**
   * Directly sets the active hero carousel slide to a specific index.
   *
   * @param index The index of the target slide.
   */
  public setHeroSlide(index: number): void {
    this.activeHeroSlide = index;
  }

  /**
   * Toggles the visibility of the shopping cart drawer.
   */
  public toggleCartDrawer(): void {
    this.showCartDrawer = !this.showCartDrawer;
  }

  /**
   * Toggles the visibility of the portal login dropdown.
   */
  public toggleAccountDropdown(): void {
    this.showAccountDropdown = !this.showAccountDropdown;
  }

  /**
   * Adds a product to the shopping cart or increments its quantity if it already exists in the cart.
   *
   * @param product The product catalog item to add.
   */
  public addToCart(product: Product): void {
    if (!(product.price > 0) || this.placingOrder) return;
    this.placedOrders = [];
    const existing: CartItem | undefined = this.cartItems.find(
      (item: CartItem): boolean => item.product.id === product.id,
    );
    if (existing) {
      if (!product.isUnique) existing.quantity += 1;
    } else {
      this.cartItems.push({ product, quantity: 1 });
    }
    this.showCartDrawer = true;
  }

  /**
   * Adds an individually tracked jewellery piece to the shopping bag.
   *
   * @param item Live jewellery item from GET /api/jewellery-items.
   */
  public addJewelleryItemToCart(item: JewelleryItemResponse): void {
    const product: Product = {
      id: `JEWEL-${item.id}`,
      name: `${item.productName} (${item.metalType} ${item.metalPurity})`,
      category: 'Jewellery',
      brand: 'NK Fine Jewellery',
      price: item.sellingPrice,
      currencyCode: item.currencyCode,
      sku: item.barcode,
      rating: 5,
      reviewCount: 1,
      primaryImage: this.jewelleryImage(item.id),
      secondaryImage: this.jewelleryImage(item.id),
      description: `Gross ${item.grossWeightGrams}g / Net ${item.netMetalWeightGrams}g`,
      productType: ProductType.Jewellery,
      isUnique: true,
    };
    this.addToCart(product);
  }

  /**
   * Removes a product entirely from the shopping cart.
   *
   * @param productId The ID of the product to remove.
   */
  public removeFromCart(productId: string): void {
    this.cartItems = this.cartItems.filter(
      (item: CartItem): boolean => item.product.id !== productId,
    );
  }

  /**
   * Updates the quantity of a product in the cart.
   *
   * @param productId The ID of the target product.
   * @param change The change value (typically +1 or -1).
   */
  public updateQuantity(productId: string, change: number): void {
    const item: CartItem | undefined = this.cartItems.find(
      (i: CartItem): boolean => i.product.id === productId,
    );
    if (item && !(change > 0 && item.product.isUnique)) {
      item.quantity += change;
      if (item.quantity <= 0) {
        this.removeFromCart(productId);
      }
    }
  }

  /**
   * Adds up the bag. Amounts in different currencies are never added together.
   *
   * @returns One total for each currency in the bag.
   */
  public getCartTotals(): CartTotal[] {
    const totals: CartTotal[] = [];
    for (const item of this.cartItems) {
      const currency: string = this.currencyOf(item.product);
      let total: CartTotal | undefined = totals.find((t: CartTotal): boolean => t.currency === currency);
      if (!total) {
        total = { currency, amount: 0 };
        totals.push(total);
      }
      total.amount = toMoney(total.amount + item.product.price * item.quantity);
    }
    return totals;
  }

  /**
   * Opens the delivery form with the signed-in customer's name.
   */
  public startCheckout(): void {
    this.checkoutError = null;
    this.showCheckout = true;
    if (!this.delivery.name && this.authState.role === 'customer') {
      this.delivery.name = this.authState.get()?.user_name ?? String();
    }
  }

  /**
   * Places the order, split into one order for each currency in the bag.
   */
  public placeOrder(): void {
    if (this.placingOrder || !this.canOrder || this.cartItems.length === 0) return;

    const delivery: DeliveryDetails = {
      name: this.delivery.name.trim(),
      phone: this.delivery.phone.trim(),
      address: this.delivery.address.trim(),
    };
    if (!delivery.name || !delivery.address || !/^\+?[\d\s()-]{7,20}$/.test(delivery.phone)) {
      this.checkoutError = 'Enter your name, a valid phone number and your address.';
      return;
    }

    const loginId: string | null =
      this.authState.role === 'customer' ? (this.authState.get()?.login_id ?? null) : null;
    const orders: Array<Observable<ShopOrder>> = this.getCartTotals().map(
      (total: CartTotal): Observable<ShopOrder> => {
        const order: NewShopOrder = {
          loginId,
          delivery,
          currency: total.currency,
          items: this.cartItems
            .filter((item: CartItem): boolean => this.currencyOf(item.product) === total.currency)
            .map((item: CartItem) => ({
              name: item.product.name,
              qty: item.quantity,
              price: item.product.price,
              sku: item.product.sku ?? item.product.id,
            })),
        };
        return this.orderService.place(order);
      },
    );

    this.placingOrder = true;
    this.checkoutError = null;
    concat(...orders)
      .pipe(toArray())
      .subscribe({
        next: (placed: ShopOrder[]): void => {
          this.placedOrders = placed;
          this.placingOrder = false;
          this.showCheckout = false;
          this.cartItems = [];
          this.jewelleryItems = this.jewelleryItems.filter(
            (item: JewelleryItemResponse): boolean => !this.orderService.isOrdered(item.barcode),
          );
          this.cd.detectChanges();
        },
        error: (err: unknown): void => {
          console.error('[Landing] Could not place the order:', err);
          this.placingOrder = false;
          this.checkoutError = 'Your order could not be placed. Please try again.';
          this.cd.detectChanges();
        },
      });
  }

  /**
   * Calculates the cumulative quantity of all items in the shopping cart.
   *
   * @returns Total number of items in the cart.
   */
  public getCartItemCount(): number {
    return this.cartItems.reduce(
      (acc: number, item: CartItem): number => acc + item.quantity,
      0,
    );
  }

  /**
   * Clears all items from the shopping cart.
   */
  public clearCart(): void {
    this.cartItems = [];
    this.showCheckout = false;
  }

  /**
   * Shows one category's products and scrolls to them.
   *
   * @param category The selected category name.
   */
  public selectCategoryAndScroll(category: string): void {
    this.clearFilters();
    this.selectedCategory =
      this.navCategories.find((name: string): boolean => name === category) ??
      this.navCategories.find((name: string): boolean => this.hasWord(name, category)) ??
      category;
    this.showMobileMenu = false;
    this.cd.detectChanges();
    this.scrollTo('products-catalog');
  }

  /**
   * Scrolls smoothly to a section of the page.
   *
   * @param id The section's element ID.
   */
  public scrollTo(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /**
   * Opens an information modal popup.
   *
   * @param type The modal identifier type ('shipping', 'returns', 'stores', 'silk').
   */
  public openInfoModal(type: InfoModalType): void {
    this.activeModal = type;
  }

  /**
   * Closes the open information modal popup.
   */
  public closeInfoModal(): void {
    this.activeModal = null;
  }

  /**
   * Handles newsletter subscription submissions.
   *
   * @param event Optional form submit event.
   */
  public onSubscribeNewsletter(event?: Event): void {
    if (event) {
      event.preventDefault();
    }
    this.newsletterError = null;

    const email: string = (this.newsletterEmail ?? String()).trim();
    if (!email || !email.includes('@') || !email.includes('.')) {
      this.newsletterError = 'Please enter a valid email address.';
      return;
    }

    this.newsletterSuccess = true;
    this.newsletterEmail = null;

    setTimeout((): void => {
      this.newsletterSuccess = false;
    }, 4500);
  }
}
