import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ProductVariantResponse } from '@models/nk-fashion.model';
import { ShopProduct } from '@models/shop.model';
import { AuthStateService } from '@services/auth/auth-state';
import { CART_STORAGE_KEY, CartService } from '@services/cart/cart.service';
import { ORDER_STORAGE_KEY, OrderService } from '@services/order/order.service';
import { CartDrawer } from '@shared-components/cart-drawer/cart-drawer';

const DELIVERY: CartDrawer['delivery'] = {
  name: 'A',
  phone: '+61 400 000 000',
  address: '1 Test St',
  suburb: 'Sydney',
  state: 'NSW',
  postcode: '2000',
  country: 'Australia',
};
const CONFLICT: { status: number; statusText: string } = { status: 409, statusText: 'Conflict' };

describe('CartDrawer', () => {
  let drawer: CartDrawer;
  let cart: CartService;
  let backend: HttpTestingController;
  let demoOrders: OrderService;

  beforeEach(() => {
    localStorage.removeItem(ORDER_STORAGE_KEY);
    localStorage.removeItem(CART_STORAGE_KEY);
    demoOrders = new OrderService({ get: () => of([]) } as unknown as HttpClient);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: OrderService, useValue: demoOrders },
      ],
    });
    TestBed.inject(AuthStateService).set({
      role: 'customer',
      login_id: 'c1',
      customer_id: 7,
      allowedPages: [],
      allowedActions: [],
    });
    const fixture: ComponentFixture<CartDrawer> = TestBed.createComponent(CartDrawer);
    drawer = fixture.componentInstance;
    cart = TestBed.inject(CartService);
    backend = TestBed.inject(HttpTestingController);
    drawer.delivery = { ...DELIVERY };
  });

  afterEach(() => {
    localStorage.removeItem(ORDER_STORAGE_KEY);
    localStorage.removeItem(CART_STORAGE_KEY);
    backend.verify();
  });

  describe('with example products', () => {
    beforeEach(() => {
      cart.add({ id: 'demo-1', sku: 'A', price: 100 } as ShopProduct, null, 2);
      cart.add({ id: 'demo-2', sku: 'B', price: 3850, currencyCode: 'INR' } as ShopProduct);
    });

    it('keeps the bag until the delivery details are complete', () => {
      drawer.delivery.phone = 'abc';
      drawer.placeOrder();
      expect(drawer.checkoutError).not.toBeNull();
      expect(cart.count).toBe(3);
    });

    it('places one demo order for each currency', () => {
      drawer.placeOrder();
      expect(drawer.placedOrders.map((o) => [o.currency, o.total])).toEqual([
        ['AUD', 200],
        ['INR', 3850],
      ]);
      expect(new Set(drawer.placedOrders.map((o) => o.orderNumber)).size).toBe(2);
      expect(drawer.isDemoOrder).toBeTrue();
      expect(cart.count).toBe(0);
      demoOrders.getOrders('c1').subscribe((list) => expect(list.length).toBe(2));
      demoOrders.getOrders('someone-else').subscribe((list) => expect(list.length).toBe(0));
    });

    it('keeps the bag if the order cannot be saved', () => {
      spyOn(Storage.prototype, 'setItem').and.throwError('full');
      drawer.placeOrder();
      expect(drawer.checkoutError).not.toBeNull();
      expect(cart.count).toBe(3);
    });
  });

  describe('with API products', () => {
    beforeEach(() => {
      const variant: ProductVariantResponse = { id: 5, sku: 'K', price: 100 } as ProductVariantResponse;
      cart.add({ id: '1', price: 100, variants: [variant] } as ShopProduct, variant, 2);
      drawer.placeOrder();
      backend.expectOne('/api/store-locations?isActive=true').flush([
        { id: 1, locationType: 'Store' },
        { id: 2, locationType: 'Warehouse' },
      ]);
    });

    /**
     * Answers the request that creates the draft.
     *
     * @param id ID of the draft.
     * @param grandTotal Total the API works out.
     * @returns The request.
     */
    function flushDraft(id: number, grandTotal: number = 200): TestRequest {
      const create: TestRequest = backend.expectOne('/api/orders');
      create.flush({ id, grandTotal });
      return create;
    }

    it('orders from the warehouse', () => {
      const create: TestRequest = flushDraft(9);
      expect(create.request.body).toEqual(
        jasmine.objectContaining({
          storeLocationId: 2,
          channel: 'Online',
          customerId: 7,
          items: [{ productVariantId: 5, jewelleryItemId: undefined, quantity: 2 }],
        }),
      );
      expect(cart.isLocked).toBeTrue();
      backend
        .expectOne('/api/orders/9/confirm')
        .flush({ orderNumber: 'NK-9', grandTotal: 200, currencyCode: 'AUD' });
      expect(drawer.placedOrders[0].orderNumber).toBe('NK-9');
      expect(cart.count).toBe(0);
      expect(cart.isLocked).toBeFalse();
    });

    it('tries the next store when one is out of stock, and cancels the first draft', () => {
      flushDraft(9);
      backend.expectOne('/api/orders/9/confirm').flush({ message: 'No stock' }, CONFLICT);
      backend.expectOne('/api/orders/9/cancel').flush({});
      expect(flushDraft(10).request.body.storeLocationId).toBe(1);
      backend.expectOne('/api/orders/10/confirm').flush({ message: 'No stock' }, CONFLICT);
      backend.expectOne('/api/orders/10/cancel').flush({});
      expect(drawer.checkoutError).toContain('No stock');
      expect(cart.count).toBe(2);
      expect(cart.isLocked).toBeFalse();
    });

    it('does not order at a price the shopper has not seen', () => {
      flushDraft(9, 250);
      backend.expectOne('/api/orders/9/cancel').flush({});
      expect(drawer.checkoutError).toContain('price');
      expect(cart.count).toBe(2);
    });
  });
});
