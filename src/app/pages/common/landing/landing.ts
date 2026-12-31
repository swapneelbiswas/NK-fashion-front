import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { catchError, forkJoin, Observable, of, Subscription } from 'rxjs';
import {
  CategoryResponse,
  JewelleryItemResponse,
  JewelleryItemStatus,
  MetalRateResponse,
  PRODUCT_TYPE_LABELS,
  ProductType,
} from '@models/nk-fashion.model';
import { CartLine, ShopProduct } from '@models/shop.model';
import { CartService } from '@services/cart/cart.service';
import { CategoryService } from '@services/category/category.service';
import { HealthCheckService, HealthStatus } from '@services/health/health-check.service';
import { JewelleryService } from '@services/jewellery/jewellery.service';
import { MetalService } from '@services/metal/metal.service';
import { OrderService } from '@services/order/order.service';
import { ShopCatalog, StorefrontService } from '@services/storefront/storefront.service';
import { CartDrawer } from '@shared-components/cart-drawer/cart-drawer';
import { ProductCard } from '@shared-components/product-card/product-card';
import { MoneyPipe } from '@utils/money';

export type InfoModalType = 'shipping' | 'returns' | 'stores' | 'silk' | null;

/** A titled row of products on the home page. */
interface ProductCollection {
  name: string;
  products: ShopProduct[];
}

const ART: string = '/assets/images/store/';

/** Products shown per collection before "View all". */
const COLLECTION_SIZE: number = 10;

/** Categories in the menu when the API has none. */
const DEFAULT_CATEGORIES: string[] = ['Sarees', 'Men', 'Couple Sets', 'Blouses', 'Jewellery'];

/**
 * Component representing the main landing page for the NK Fashions storefront.
 * Connects to the NK Fashion REST API for products, variants, categories, metal rates,
 * and jewellery items, with graceful fallback to demo storefront data when offline.
 */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CartDrawer, FormsModule, MoneyPipe, NgTemplateOutlet, ProductCard, RouterModule],
  templateUrl: './landing.html',
  styleUrls: ['./landing.scss'],
})
export class Landing implements OnInit, OnDestroy {
  public products: ShopProduct[] = [];
  public apiCategories: CategoryResponse[] = [];
  public flatCategories: CategoryResponse[] = [];
  public navCategories: string[] = DEFAULT_CATEGORIES;
  public collections: ProductCollection[] = [];
  public activeMetalRates: MetalRateResponse[] = [];
  public jewelleryItems: ShopProduct[] = [];

  // UI State
  public activeHeroSlide: number = 0;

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
    public readonly cart: CartService,
    private readonly healthCheckService: HealthCheckService,
    private readonly storefront: StorefrontService,
    private readonly categoryService: CategoryService,
    private readonly metalService: MetalService,
    private readonly jewelleryService: JewelleryService,
    private readonly cd: ChangeDetectorRef,
    private readonly orderService: OrderService,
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
   * Loads products, categories, metal rates and in-stock jewellery pieces.
   * Example products are shown if the API has none for shoppers.
   */
  public loadStorefrontCatalog(): void {
    this.catalogLoading = true;
    this.cd.detectChanges();

    this.catalogSub?.unsubscribe();
    this.catalogSub = forkJoin({
      catalog: this.storefront.loadCatalog().pipe(
        catchError((err: unknown): Observable<ShopCatalog> => {
          console.error('[Landing] Could not load the products:', err);
          return of({ products: [], isLive: false });
        }),
      ),
      categories: this.categoryService.getActiveCategoryTree().pipe(catchError(() => of([]))),
      rates: this.metalService.getMetalRates().pipe(catchError(() => of([]))),
      jewellery: this.jewelleryService
        .getJewelleryItems({ status: JewelleryItemStatus.InStock, page: 1, pageSize: 12 })
        .pipe(catchError(() => of(null))),
    }).subscribe(({ catalog, categories, rates, jewellery }): void => {
      this.apiCategories = categories;
      this.flatCategories = this.flattenCategories(categories);
      if (categories.length > 0) {
        this.navCategories = categories.map((c: CategoryResponse): string => c.name);
      }
      this.activeMetalRates = rates.filter((r: MetalRateResponse): boolean => !r.effectiveToUtc);
      this.jewelleryItems = (jewellery?.items ?? [])
        .filter((item: JewelleryItemResponse): boolean => !this.orderService.isOrdered(item.barcode))
        .map((item: JewelleryItemResponse): ShopProduct => this.storefront.fromJewellery(item));
      this.isLiveApiCatalog = catalog.isLive;
      this.setProducts(catalog.products);
      this.catalogLoading = false;
      this.cd.detectChanges();
    });
  }

  /**
   * Stores the catalogue and groups it into one collection per category.
   *
   * @param products Products to show.
   */
  private setProducts(products: ShopProduct[]): void {
    this.products = products;
    const groups: Map<string, ShopProduct[]> = new Map();
    for (const product of products) {
      groups.set(product.category, [...(groups.get(product.category) ?? []), product]);
    }
    this.collections = [...groups].map(
      ([name, items]: [string, ShopProduct[]]): ProductCollection => ({
        name,
        products: items.slice(0, COLLECTION_SIZE),
      }),
    );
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
  public getFilteredProducts(): ShopProduct[] {
    const query: string = this.searchQuery.trim().toLowerCase();
    const categoryIds: number[] = this.selectedCategoryIds();

    return this.products.filter((p: ShopProduct): boolean => {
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
   * Toggles the visibility of the portal login dropdown.
   */
  public toggleAccountDropdown(): void {
    this.showAccountDropdown = !this.showAccountDropdown;
  }

  /**
   * Takes jewellery pieces that were just ordered off the page.
   *
   * @param lines Lines of the order.
   */
  public onOrdered(lines: CartLine[]): void {
    this.jewelleryItems = this.jewelleryItems.filter(
      (item: ShopProduct): boolean =>
        !lines.some((line: CartLine): boolean => line.productId === item.id),
    );
    this.cd.detectChanges();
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
