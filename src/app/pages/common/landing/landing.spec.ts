import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef } from '@angular/core';
import { of } from 'rxjs';
import { Landing } from '@pages/common/landing/landing';
import { AuthStateService } from '@services/auth/auth-state';
import { ORDER_STORAGE_KEY, OrderService } from '@services/order/order.service';

type ShopProduct = Parameters<Landing['addToCart']>[0];

/**
 * Creates the shop page without loading a catalogue.
 *
 * @returns The page.
 */
function createShop(): Landing {
  const unused: never = null as never;
  return new Landing(unused, unused, unused, unused, unused, unused, unused, unused, unused);
}

describe('Landing cart', () => {
  it('does not sell products without a price', () => {
    const shop: Landing = createShop();
    shop.addToCart({ id: '1', price: 0 } as ShopProduct);
    expect(shop.getCartItemCount()).toBe(0);

    shop.addToCart({ id: '2', price: 100 } as ShopProduct);
    expect(shop.getCartItemCount()).toBe(1);
  });

  it('adds a one-of-a-kind piece only once', () => {
    const shop: Landing = createShop();
    const ring: ShopProduct = { id: 'JEWEL-1', price: 100, isUnique: true } as ShopProduct;
    shop.addToCart(ring);
    shop.addToCart(ring);
    shop.updateQuantity('JEWEL-1', 1);
    expect(shop.getCartItemCount()).toBe(1);

    shop.updateQuantity('JEWEL-1', -1);
    expect(shop.getCartItemCount()).toBe(0);
  });
});

describe('Landing checkout', () => {
  let shop: Landing;
  let orders: OrderService;

  beforeEach(() => {
    localStorage.removeItem(ORDER_STORAGE_KEY);
    const authState: AuthStateService = new AuthStateService();
    authState.set({ role: 'customer', login_id: 'c1', allowedPages: [], allowedActions: [] });
    orders = new OrderService({ get: () => of([]) } as unknown as HttpClient);
    const unused: never = null as never;
    const cd: ChangeDetectorRef = { detectChanges: (): void => undefined } as ChangeDetectorRef;
    shop = new Landing(unused, unused, unused, unused, unused, unused, cd, orders, authState);
    shop.addToCart({ id: '1', sku: 'A', price: 100 } as ShopProduct);
    shop.updateQuantity('1', 1);
    shop.addToCart({ id: '2', sku: 'B', price: 3850, currencyCode: 'INR' } as ShopProduct);
    shop.startCheckout();
  });

  afterEach(() => localStorage.removeItem(ORDER_STORAGE_KEY));

  it('keeps the bag until the delivery details are complete', () => {
    shop.delivery = { name: 'A', phone: 'abc', address: 'B' };
    shop.placeOrder();
    expect(shop.checkoutError).not.toBeNull();
    expect(shop.getCartItemCount()).toBe(3);
  });

  it('places one order for each currency', () => {
    shop.delivery = { name: 'A', phone: '+91 98300 00000', address: 'B' };
    shop.placeOrder();
    expect(shop.placedOrders.map((o) => [o.currency, o.total])).toEqual([
      ['AUD', 200],
      ['INR', 3850],
    ]);
    expect(new Set(shop.placedOrders.map((o) => o.orderNumber)).size).toBe(2);
    expect(shop.getCartItemCount()).toBe(0);
    orders.getOrders('c1').subscribe((list) => expect(list.length).toBe(2));
    orders.getOrders('someone-else').subscribe((list) => expect(list.length).toBe(0));
  });

  it('keeps the bag if the order cannot be saved', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('full');
    shop.delivery = { name: 'A', phone: '+91 98300 00000', address: 'B' };
    shop.placeOrder();
    expect(shop.checkoutError).not.toBeNull();
    expect(shop.getCartItemCount()).toBe(3);
  });
});
