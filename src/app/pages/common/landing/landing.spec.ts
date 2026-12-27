import { Landing } from '@pages/common/landing/landing';

type ShopProduct = Parameters<Landing['addToCart']>[0];

/**
 * Creates the shop page without loading a catalogue.
 *
 * @returns The page.
 */
function createShop(): Landing {
  const unused: never = null as never;
  return new Landing(unused, unused, unused, unused, unused, unused, unused);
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
