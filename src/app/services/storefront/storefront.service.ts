import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import {
  JewelleryItemResponse,
  JewelleryItemStatus,
  PagedJewelleryItemResponse,
  PRODUCT_TYPE_LABELS,
  ProductImageResponse,
  ProductResponse,
  ProductType,
  ProductVariantResponse,
} from '@models/nk-fashion.model';
import { ShopProduct } from '@models/shop.model';
import { JewelleryService } from '@services/jewellery/jewellery.service';
import { ProductService } from '@services/product/product.service';
import { STORE_CURRENCY } from '@utils/money';

/** What the shop can show right now. */
export interface ShopCatalog {
  products: ShopProduct[];
  /** False when the products are the examples from products.json. */
  isLive: boolean;
}

/** Product in products.json. */
type DemoProduct = Omit<ShopProduct, 'images'>;

const DEMO_PREFIX: string = 'demo-';
const PIECE_PREFIX: string = 'piece-';

const ART: string = '/assets/images/store/';
const JEWELLERY_ART: string[] = ['jewel-gold', 'jewel-green', 'jewel-pearl', 'jewel-sapphire'];

/**
 * Placeholder artwork by garment, for API products without photos.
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
 * Prepares API products, jewellery pieces and example products for the shop.
 */
@Injectable({ providedIn: 'root' })
export class StorefrontService {
  /** The last loaded catalogue, so a product page needn't load it again. */
  private catalog: ShopCatalog | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly productService: ProductService,
    private readonly jewelleryService: JewelleryService,
  ) {}

  /**
   * Loads the active products with their variants. The example products are
   * used if the API can't be reached, refuses the request or has no products.
   *
   * @returns Observable emitting the catalogue.
   */
  public loadCatalog(): Observable<ShopCatalog> {
    return this.productService.getProducts({ isActive: true }).pipe(
      catchError(() => of([])),
      switchMap((products: ProductResponse[]): Observable<ShopProduct[]> =>
        products.length > 0
          ? forkJoin(
              products.map((p: ProductResponse): Observable<ShopProduct> =>
                this.productService.getProductVariants(p.id).pipe(
                  catchError(() => of([])),
                  map((variants: ProductVariantResponse[]) => this.fromApi(p, variants)),
                ),
              ),
            )
          : of([]),
      ),
      switchMap((products: ShopProduct[]): Observable<ShopCatalog> =>
        products.length > 0
          ? of({ products, isLive: true })
          : this.loadDemoProducts().pipe(map((demo) => ({ products: demo, isLive: false }))),
      ),
      tap((catalog: ShopCatalog): void => {
        this.catalog = catalog;
      }),
    );
  }

  /**
   * Loads one product, jewellery piece or example product.
   *
   * @param id Product ID from the page's address.
   * @returns Observable emitting the product, or `null` if there is none.
   */
  public loadProduct(id: string): Observable<ShopProduct | null> {
    if (id.startsWith(DEMO_PREFIX)) {
      return this.loadDemoProducts().pipe(
        map((all: ShopProduct[]) => all.find((p: ShopProduct): boolean => p.id === id) ?? null),
      );
    }

    const isPiece: boolean = id.startsWith(PIECE_PREFIX);
    const digits: string = isPiece ? id.slice(PIECE_PREFIX.length) : id;
    // The API's IDs are 32-bit numbers; it answers 400 to anything longer.
    if (!/^[1-9]\d{0,8}$/.test(digits)) return of(null);
    const apiId: number = Number(digits);

    const product$: Observable<ShopProduct> = isPiece
      ? this.jewelleryService
          .getJewelleryItemById(apiId)
          .pipe(map((item: JewelleryItemResponse) => this.fromJewellery(item)))
      : forkJoin({
          product: this.productService.getProductById(apiId),
          variants: this.productService.getProductVariants(apiId),
        }).pipe(map(({ product, variants }) => this.fromApi(product, variants)));

    return product$.pipe(
      catchError((err: unknown): Observable<null> =>
        err instanceof HttpErrorResponse && err.status === 404 ? of(null) : throwError(() => err),
      ),
    );
  }

  /**
   * Finds products to show next to another one: the same category first.
   *
   * @param product The product on the page.
   * @param count How many to return.
   * @returns Observable emitting the products.
   */
  public loadRelated(product: ShopProduct, count: number): Observable<ShopProduct[]> {
    return (this.catalog ? of(this.catalog) : this.loadCatalog()).pipe(
      map(({ products }: ShopCatalog): ShopProduct[] => {
        const others: ShopProduct[] = products.filter((p: ShopProduct): boolean => p.id !== product.id);
        const isSame: (p: ShopProduct) => boolean = (p) => p.category === product.category;
        return [...others.filter(isSame), ...others.filter((p) => !isSame(p))].slice(0, count);
      }),
    );
  }

  /**
   * Finds the pieces that can be bought of a jewellery product. The API only
   * sells jewellery by the piece, never by variant.
   *
   * @param product The jewellery product.
   * @returns Observable emitting the pieces in stock, cheapest first.
   */
  public loadPieces(product: ShopProduct): Observable<ShopProduct[]> {
    return this.jewelleryService
      .getJewelleryItems({
        search: product.name,
        status: JewelleryItemStatus.InStock,
        sortBy: 'price_low',
        page: 1,
        pageSize: 50,
      })
      .pipe(
        map((page: PagedJewelleryItemResponse): ShopProduct[] =>
          page.items
            .filter((item: JewelleryItemResponse): boolean => item.productName === product.name)
            .map((item: JewelleryItemResponse) => this.fromJewellery(item)),
        ),
      );
  }

  /**
   * Prepares a tracked jewellery piece for the shop.
   *
   * @param item The piece.
   * @returns The product.
   */
  public fromJewellery(item: JewelleryItemResponse): ShopProduct {
    const image: string = `${ART}${JEWELLERY_ART[item.id % JEWELLERY_ART.length]}.svg`;
    return {
      id: `${PIECE_PREFIX}${item.id}`,
      name: `${item.productName} (${item.metalType} ${item.metalPurity})`,
      category: 'Jewellery',
      brand: 'NK Fine Jewellery',
      price: item.status === JewelleryItemStatus.InStock ? item.sellingPrice : 0,
      currencyCode: item.currencyCode,
      sku: item.barcode,
      primaryImage: image,
      secondaryImage: image,
      images: [image],
      description: `${item.metalType} ${item.metalPurity}, ${item.netMetalWeightGrams} g of metal. This is a single piece, sold with its own barcode.`,
      productType: ProductType.Jewellery,
      isUnique: true,
      jewellery: item,
    };
  }

  /**
   * Prepares an API product for the shop.
   *
   * @param p The product.
   * @param allVariants Its variants, active or not.
   * @returns The product.
   */
  private fromApi(p: ProductResponse, allVariants: ProductVariantResponse[]): ShopProduct {
    const isJewellery: boolean = p.productType === ProductType.Jewellery;
    const variants: ProductVariantResponse[] = allVariants.filter(
      (v: ProductVariantResponse): boolean => v.isActive,
    );
    const prices: number[] = variants
      .map((v: ProductVariantResponse): number => v.price)
      .filter((price: number): boolean => price > 0);
    const category: string =
      p.categories[0]?.name ?? PRODUCT_TYPE_LABELS[p.productType] ?? 'Collection';
    const images: string[] = [...(p.images ?? [])]
      .sort(
        (a: ProductImageResponse, b: ProductImageResponse): number =>
          Number(b.isPrimary) - Number(a.isPrimary) || a.displayOrder - b.displayOrder,
      )
      .map((image: ProductImageResponse): string => image.imageUrl);
    if (images.length === 0) images.push(this.placeholderImage(`${p.name} ${category}`, p.id));

    return {
      id: String(p.id),
      name: p.name,
      category,
      brand: p.brand || 'NK Fashions',
      price: isJewellery || prices.length === 0 ? 0 : Math.min(...prices),
      hasPriceRange: new Set(prices).size > 1,
      currencyCode: STORE_CURRENCY,
      sku: variants[0]?.sku ?? p.slug,
      primaryImage: images[0],
      secondaryImage: images[1] ?? images[0],
      images,
      description: p.description,
      productType: p.productType,
      categoryIds: p.categories.map((c: { id: number }): number => c.id),
      isFeatured: p.isFeatured,
      variants: isJewellery ? [] : variants,
    };
  }

  /**
   * Loads the example products.
   *
   * @returns Observable emitting the products.
   */
  private loadDemoProducts(): Observable<ShopProduct[]> {
    return this.http.get<DemoProduct[]>('/assets/data/products.json').pipe(
      map((products: DemoProduct[]): ShopProduct[] =>
        products.map((p: DemoProduct): ShopProduct => ({
          ...p,
          id: `${DEMO_PREFIX}${p.id}`,
          images: [...new Set([p.primaryImage, p.secondaryImage])],
        })),
      ),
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
}
