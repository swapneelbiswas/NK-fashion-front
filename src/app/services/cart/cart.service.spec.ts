import { ProductVariantResponse } from '@models/nk-fashion.model';
import { ShopProduct } from '@models/shop.model';
import { CART_STORAGE_KEY, CartService } from '@services/cart/cart.service';

const SMALL: ProductVariantResponse = { id: 1, size: 'S', sku: 'K-S', price: 90 } as ProductVariantResponse;
const LARGE: ProductVariantResponse = { id: 2, size: 'L', sku: 'K-L', price: 100 } as ProductVariantResponse;

describe('CartService', () => {
  let cart: CartService;

  beforeEach(() => {
    localStorage.removeItem(CART_STORAGE_KEY);
    cart = new CartService();
  });

  afterEach(() => localStorage.removeItem(CART_STORAGE_KEY));

  it('does not sell products without a price', () => {
    expect(cart.add({ id: '1', price: 0 } as ShopProduct)).toBeFalse();
    expect(cart.count).toBe(0);
  });

  it('adds a one-of-a-kind piece only once', () => {
    const ring: ShopProduct = { id: 'piece-1', price: 100, isUnique: true } as ShopProduct;
    cart.add(ring);
    cart.add(ring);
    cart.changeQuantity('piece-1', 1);
    expect(cart.count).toBe(1);

    cart.changeQuantity('piece-1', -1);
    expect(cart.lines.length).toBe(0);
  });

  it('keeps one line for each variant, at its own price', () => {
    const kurta: ShopProduct = { id: '1', price: 90, variants: [SMALL, LARGE] } as ShopProduct;
    expect(cart.add(kurta)).toBeFalse();
    cart.add(kurta, SMALL);
    cart.add(kurta, LARGE, 2);
    cart.add(kurta, SMALL);
    expect(cart.lines.map((l) => [l.sku, l.quantity])).toEqual([
      ['K-L', 2],
      ['K-S', 2],
    ]);
    expect(cart.totals).toEqual([{ currency: 'AUD', amount: 380 }]);
  });

  it('is still there after a reload', () => {
    cart.add({ id: '1', price: 90, variants: [SMALL] } as ShopProduct);
    expect(new CartService().lines[0].productVariantId).toBe(1);
  });

  it('ignores a damaged saved bag', () => {
    localStorage.setItem(CART_STORAGE_KEY, '{oops');
    expect(new CartService().count).toBe(0);
  });

  it('does not change while an order is being placed', () => {
    cart.add({ id: '1', price: 90 } as ShopProduct);
    cart.isLocked = true;
    cart.remove('1');
    cart.add({ id: '2', price: 90 } as ShopProduct);
    expect(cart.count).toBe(1);
  });
});
