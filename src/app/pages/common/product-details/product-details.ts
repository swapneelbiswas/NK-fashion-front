import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, ParamMap, RouterLink } from '@angular/router';
import { catchError, map, Observable, of, Subscription, switchMap, tap } from 'rxjs';
import { ProductType, ProductVariantResponse } from '@models/nk-fashion.model';
import { ShopProduct } from '@models/shop.model';
import { CartService, MAX_QUANTITY, variantLabel } from '@services/cart/cart.service';
import { StorefrontService } from '@services/storefront/storefront.service';
import { CartDrawer } from '@shared-components/cart-drawer/cart-drawer';
import { ProductCard } from '@shared-components/product-card/product-card';
import { MoneyPipe } from '@utils/money';

/** Related products shown under the product. */
const RELATED_COUNT: number = 4;

/** Clothing sizes from small to large. Other sizes keep the API's order. */
const SIZE_ORDER: string[] = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL'];

/** A row such as "Metal: Gold 22K". */
interface ProductFact {
  label: string;
  value: string;
}

type PageState = 'loading' | 'ready' | 'not-found' | 'error';

/**
 * Page of one product: photos, size and colour, price and description.
 * It also shows single jewellery pieces and the example products.
 */
@Component({
  selector: 'app-product-details',
  standalone: true,
  imports: [CartDrawer, MoneyPipe, ProductCard, RouterLink],
  templateUrl: './product-details.html',
  styleUrl: './product-details.scss',
})
export class ProductDetails implements OnInit, OnDestroy {
  public state: PageState = 'loading';
  public product: ShopProduct | null = null;
  public related: ShopProduct[] = [];
  /** Pieces of a jewellery product: `undefined` while loading, `null` if that failed. */
  public pieces: ShopProduct[] | null | undefined;
  public activeImage: string | null = null;

  public sizes: string[] = [];
  public colours: string[] = [];
  public selectedSize: string | null = null;
  public selectedColour: string | null = null;
  /** Used instead of size and colour when those don't tell the variants apart. */
  public plainOptions: ProductVariantResponse[] = [];
  public selectedOption: ProductVariantResponse | null = null;

  public quantity: number = 1;
  public readonly maxQuantity: number = MAX_QUANTITY;
  /** Shown when something must be chosen before buying. */
  public choiceError: string | null = null;

  private productId: string = String();
  private readonly pageTitle: string;
  private subscription?: Subscription;
  private extras?: Subscription;

  constructor(
    public readonly cart: CartService,
    private readonly route: ActivatedRoute,
    private readonly storefront: StorefrontService,
    private readonly title: Title,
    private readonly cd: ChangeDetectorRef,
  ) {
    this.pageTitle = this.title.getTitle();
  }

  /**
   * Loads the product, and again when a related product is opened.
   */
  public ngOnInit(): void {
    this.subscription = this.route.paramMap
      .pipe(
        map((params: ParamMap): string => params.get('id') ?? String()),
        tap((id: string): void => {
          this.productId = id;
          this.startLoading();
          window.scrollTo(0, 0);
        }),
        switchMap((id: string): Observable<ShopProduct | null | undefined> => this.fetch(id)),
      )
      .subscribe((product: ShopProduct | null | undefined): void => this.show(product));
  }

  /**
   * Stops loading and puts the page title back.
   */
  public ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.extras?.unsubscribe();
    this.title.setTitle(this.pageTitle);
  }

  /**
   * Loads the product again after an error.
   */
  public retry(): void {
    this.startLoading();
    this.extras = this.fetch(this.productId).subscribe(
      (product: ShopProduct | null | undefined): void => this.show(product),
    );
  }

  /**
   * The chosen variant.
   *
   * @returns The variant, or `null` while something still has to be chosen.
   */
  public get variant(): ProductVariantResponse | null {
    if (this.plainOptions.length > 0) return this.selectedOption;
    return this.findVariant(this.selectedSize, this.selectedColour) ?? null;
  }

  /**
   * @returns Price of the chosen variant, or the lowest price.
   */
  public get price(): number {
    return this.variant?.price ?? this.product?.price ?? 0;
  }

  /**
   * @returns Whether other options cost more than the shown price.
   */
  public get isFromPrice(): boolean {
    return !this.variant && !!this.product?.hasPriceRange;
  }

  /**
   * @returns Whether this is jewellery that is bought by the piece.
   */
  public get isSoldByPiece(): boolean {
    return this.product?.productType === ProductType.Jewellery && !this.product.isUnique;
  }

  /**
   * @returns Whether this is a single piece that was already sold or reserved.
   */
  public get isSoldOut(): boolean {
    return !!this.product?.jewellery && this.product.jewellery.status !== 'InStock';
  }

  /**
   * Details of the product or the chosen variant.
   *
   * @returns Rows to show under the description.
   */
  public get facts(): ProductFact[] {
    const product: ShopProduct | null = this.product;
    if (!product) return [];

    const rows: Array<[string, string | null | undefined]> = [
      ['Category', product.category],
      ['Brand', product.brand],
    ];
    const item: ShopProduct['jewellery'] = product.jewellery;
    if (item) {
      rows.push(
        ['Metal', `${item.metalType} ${item.metalPurity}`],
        ['Gross weight', `${item.grossWeightGrams} g`],
        ['Net metal weight', `${item.netMetalWeightGrams} g`],
        ['Stones', item.stoneWeightCarats > 0 ? `${item.stoneWeightCarats} ct` : null],
        ['Barcode', item.barcode],
      );
    } else if (!this.isSoldByPiece) {
      rows.push(['SKU', this.variant?.sku ?? (this.product?.variants?.length ? null : product.sku)]);
    }
    return rows
      .filter(([, value]): boolean => !!value)
      .map(([label, value]): ProductFact => ({ label, value: value! }));
  }

  /**
   * Chooses a size.
   *
   * @param size The size.
   */
  public selectSize(size: string): void {
    this.selectedSize = size;
    // Not every colour comes in every size.
    if (this.selectedColour && !this.findVariant(size, this.selectedColour)) this.selectedColour = null;
    this.choiceError = null;
  }

  /**
   * Chooses a colour.
   *
   * @param colour The colour.
   */
  public selectColour(colour: string): void {
    this.selectedColour = colour;
    if (this.selectedSize && !this.findVariant(this.selectedSize, colour)) this.selectedSize = null;
    this.choiceError = null;
  }

  /**
   * Chooses a variant from the plain list.
   *
   * @param variant The variant.
   */
  public selectOption(variant: ProductVariantResponse): void {
    this.selectedOption = variant;
    this.choiceError = null;
  }

  /**
   * Names a variant in the plain list.
   *
   * @param variant The variant.
   * @returns Size and colour with the SKU, which is always unique.
   */
  public optionLabel(variant: ProductVariantResponse): string {
    const label: string | null = variantLabel(variant);
    return label ? `${label} (${variant.sku})` : variant.sku;
  }

  /**
   * Checks whether a size exists in the chosen colour.
   *
   * @param size The size.
   * @returns `true` if it exists.
   */
  public hasSize(size: string): boolean {
    return !this.selectedColour || !!this.findVariant(size, this.selectedColour);
  }

  /**
   * Changes the quantity within the allowed range.
   *
   * @param change The change, such as +1 or -1.
   */
  public changeQuantity(change: number): void {
    this.quantity = Math.min(MAX_QUANTITY, Math.max(1, this.quantity + change));
  }

  /**
   * Adds the chosen variant to the bag, or says what still has to be chosen.
   */
  public addToBag(): void {
    const product: ShopProduct | null = this.product;
    if (!product || this.cart.isLocked) return;

    if ((product.variants?.length ?? 0) > 0 && !this.variant) {
      const missing: string[] = [];
      if (this.colours.length > 0 && !this.selectedColour) missing.push('a colour');
      if (this.sizes.length > 0 && !this.selectedSize) missing.push('a size');
      this.choiceError = `Choose ${missing.join(' and ') || 'an option'} first.`;
      return;
    }
    this.cart.add(product, this.variant, product.isUnique ? 1 : this.quantity);
  }

  /**
   * Replaces a photo that can't be loaded, so no broken picture shows.
   *
   * @param url The photo's address.
   */
  public onImageError(url: string): void {
    if (!this.product || this.product.images.length < 2) return;
    this.product.images = this.product.images.filter((image: string): boolean => image !== url);
    if (this.activeImage === url) this.activeImage = this.product.images[0];
  }

  /**
   * Clears the page before another product is shown.
   */
  private startLoading(): void {
    this.extras?.unsubscribe();
    this.state = 'loading';
    this.product = null;
    this.related = [];
    this.pieces = undefined;
    this.quantity = 1;
    this.choiceError = null;
    this.cd.detectChanges();
  }

  /**
   * Loads a product.
   *
   * @param id Product ID.
   * @returns Observable emitting the product, `null` if there is none, or `undefined` on an error.
   */
  private fetch(id: string): Observable<ShopProduct | null | undefined> {
    return this.storefront.loadProduct(id).pipe(
      catchError((err: unknown): Observable<undefined> => {
        console.error('[ProductDetails] Could not load the product:', err);
        return of(undefined);
      }),
    );
  }

  /**
   * Shows the loaded product.
   *
   * @param product The product, `null` if there is none, or `undefined` on an error.
   */
  private show(product: ShopProduct | null | undefined): void {
    if (!product) {
      this.state = product === null ? 'not-found' : 'error';
      this.title.setTitle(this.pageTitle);
      this.cd.detectChanges();
      return;
    }
    this.product = product;
    this.activeImage = product.images[0];
    this.state = 'ready';
    this.title.setTitle(`${product.name} | NK Fashions`);
    this.setUpOptions(product.variants ?? []);
    this.cd.detectChanges();
    this.loadExtras(product);
  }

  /**
   * Loads the related products and, for jewellery, the pieces. The page works without them.
   *
   * @param product The product on the page.
   */
  private loadExtras(product: ShopProduct): void {
    this.extras?.unsubscribe();
    // A separate parent: a finished request would cancel the ones added to it.
    this.extras = new Subscription();
    this.extras.add(
      this.storefront
        .loadRelated(product, RELATED_COUNT)
        .pipe(catchError(() => of([])))
        .subscribe((related: ShopProduct[]): void => {
          this.related = related;
          this.cd.detectChanges();
        }),
    );
    if (this.isSoldByPiece) {
      this.extras.add(
        this.storefront
          .loadPieces(product)
          .pipe(catchError(() => of(null)))
          .subscribe((pieces: ShopProduct[] | null): void => {
            this.pieces = pieces;
            this.cd.detectChanges();
          }),
      );
    }
  }

  /**
   * Works out which sizes and colours can be chosen, and chooses those that
   * leave no choice.
   *
   * @param variants Active variants.
   */
  private setUpOptions(variants: ProductVariantResponse[]): void {
    const rank: (size: string) => number = (size) => {
      const index: number = SIZE_ORDER.indexOf(size.toUpperCase());
      return index < 0 ? SIZE_ORDER.length : index;
    };
    const sizes: string[] = this.distinct(variants.map((v: ProductVariantResponse) => v.size));
    this.sizes = sizes.sort((a: string, b: string): number => rank(a) - rank(b));
    this.colours = this.distinct(variants.map((v: ProductVariantResponse) => v.colour));

    // Some variants may lack a size or colour, or have the same ones.
    const isClear: boolean =
      variants.every(
        (v: ProductVariantResponse): boolean =>
          !!v.size === this.sizes.length > 0 && !!v.colour === this.colours.length > 0,
      ) && new Set(variants.map(variantLabel)).size === variants.length;
    this.plainOptions = isClear ? [] : variants;
    if (!isClear) {
      this.sizes = [];
      this.colours = [];
    }

    this.selectedOption = null;
    this.selectedSize = this.sizes.length === 1 ? this.sizes[0] : null;
    this.selectedColour = this.colours.length === 1 ? this.colours[0] : null;
  }

  /**
   * Finds the variant with a size and colour.
   *
   * @param size The size, or `null` if there are none.
   * @param colour The colour, or `null` if there are none.
   * @returns The variant, if it exists.
   */
  private findVariant(size: string | null, colour: string | null): ProductVariantResponse | undefined {
    return this.product?.variants?.find(
      (v: ProductVariantResponse): boolean =>
        (v.size || null) === size && (v.colour || null) === colour,
    );
  }

  /**
   * Lists the different values.
   *
   * @param values Sizes or colours, some of them empty.
   * @returns Each value once.
   */
  private distinct(values: Array<string | null | undefined>): string[] {
    return [...new Set(values.filter((value): value is string => !!value))];
  }
}
