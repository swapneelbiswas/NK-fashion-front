import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ProductDetails } from '@pages/common/product-details/product-details';
import { CART_STORAGE_KEY, CartService } from '@services/cart/cart.service';

const PRODUCT: object = {
  id: 1,
  name: 'Tussar Kurta',
  productType: 'Clothing',
  categories: [],
  images: [
    { id: 1, imageUrl: '/uploads/back.png', isPrimary: false, displayOrder: 0 },
    { id: 2, imageUrl: '/uploads/front.png', isPrimary: true, displayOrder: 1 },
  ],
};

/**
 * Creates a variant.
 *
 * @param id Variant ID.
 * @param size Size.
 * @param colour Colour.
 * @param price Price.
 * @returns The variant.
 */
function variant(id: number, size: string | null, colour: string | null, price: number): object {
  return { id, size, colour, price, sku: `K-${id}`, isActive: true };
}

describe('ProductDetails', () => {
  let page: ProductDetails;
  let fixture: ComponentFixture<ProductDetails>;
  let backend: HttpTestingController;
  let cart: CartService;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  /**
   * Opens a product page.
   *
   * @param id ID in the address.
   */
  function open(id: string): void {
    params = new BehaviorSubject(convertToParamMap({ id }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    cart = TestBed.inject(CartService);
    fixture = TestBed.createComponent(ProductDetails);
    page = fixture.componentInstance;
    fixture.detectChanges();
  }

  /**
   * Answers the requests for product 1.
   *
   * @param variants Its variants.
   */
  function flush(variants: object[]): void {
    backend.expectOne('/api/products/1').flush(PRODUCT);
    backend.expectOne('/api/products/1/variants').flush(variants);
  }

  beforeEach(() => localStorage.removeItem(CART_STORAGE_KEY));
  afterEach(() => localStorage.removeItem(CART_STORAGE_KEY));

  it('shows the main photo first and the lowest price', () => {
    open('1');
    flush([variant(1, 'L', 'Ivory', 120), variant(2, 'S', 'Ivory', 90)]);
    expect(page.activeImage).toBe('/uploads/front.png');
    expect(page.sizes).toEqual(['S', 'L']);
    expect(page.price).toBe(90);
    expect(page.isFromPrice).toBeTrue();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Tussar Kurta');
  });

  it('asks for a size before it adds to the bag', () => {
    open('1');
    flush([variant(1, 'S', 'Ivory', 90), variant(2, 'L', 'Ivory', 120)]);
    page.addToBag();
    expect(page.choiceError).toBe('Choose a size first.');
    expect(cart.count).toBe(0);

    page.selectSize('L');
    page.changeQuantity(1);
    page.addToBag();
    expect(cart.lines[0]).toEqual(
      jasmine.objectContaining({ productVariantId: 2, price: 120, quantity: 2, option: 'L / Ivory' }),
    );
  });

  it('drops the size when it is not made in the chosen colour', () => {
    open('1');
    flush([variant(1, 'S', 'Ivory', 90), variant(2, 'L', 'Red', 90)]);
    page.selectSize('S');
    page.selectColour('Red');
    expect(page.selectedSize).toBeNull();
    expect(page.hasSize('S')).toBeFalse();
  });

  it('lists the variants when size and colour do not tell them apart', () => {
    open('1');
    flush([variant(1, 'S', null, 90), variant(2, null, null, 95)]);
    expect(page.sizes).toEqual([]);
    page.selectOption(page.plainOptions[1]);
    expect(page.price).toBe(95);
  });

  it('says when a product does not exist, without asking the API for nonsense', () => {
    open('abc');
    expect(page.state).toBe('not-found');
    params.next(convertToParamMap({ id: '1' }));
    const missing: { status: number; statusText: string } = { status: 404, statusText: 'Not Found' };
    backend.expectOne('/api/products/1/variants');
    backend.expectOne('/api/products/1').flush(null, missing);
    expect(page.state).toBe('not-found');
  });

  it('shows the pieces of a jewellery product, whichever request answers first', () => {
    open('1');
    backend.expectOne('/api/products/1').flush({ ...PRODUCT, productType: 'Jewellery' });
    backend.expectOne('/api/products/1/variants').flush([]);
    backend.expectOne('/api/products?isActive=true').flush([{ ...PRODUCT, id: 2 }]);
    backend.expectOne('/api/products/2/variants').flush([]);
    expect(page.related.length).toBe(1);
    expect(page.pieces).toBeUndefined();

    backend
      .expectOne((req) => req.url === '/api/jewellery-items')
      .flush({ items: [{ id: 5, productName: 'Tussar Kurta', status: 'InStock', sellingPrice: 900 }] });
    expect(page.pieces?.map((piece) => piece.id)).toEqual(['piece-5']);
  });

  it('can be loaded again after an error', () => {
    open('1');
    backend.expectOne('/api/products/1/variants');
    backend.expectOne('/api/products/1').flush(null, { status: 500, statusText: 'Error' });
    expect(page.state).toBe('error');
    page.retry();
    flush([variant(1, null, null, 90)]);
    expect(page.state).toBe('ready');
  });
});
