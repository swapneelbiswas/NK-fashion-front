import { Injectable } from '@angular/core';
import { ProductVariantResponse } from '@models/nk-fashion.model';
import { CartLine, CartTotal, ShopProduct } from '@models/shop.model';
import { STORE_CURRENCY, toMoney } from '@utils/money';

/** Where the bag is kept in the browser. */
export const CART_STORAGE_KEY: string = 'nk_cart';

/** Most the API accepts on one order line. */
export const MAX_QUANTITY: number = 100;

/**
 * Names the chosen size and colour.
 *
 * @param variant The variant.
 * @returns Text such as "M / Ivory", or `null` if it has neither.
 */
export function variantLabel(variant: ProductVariantResponse | null | undefined): string | null {
  return [variant?.size, variant?.colour].filter(Boolean).join(' / ') || null;
}

/**
 * The shopping bag, shared by all shop pages and kept after a reload.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  /** Whether the bag drawer is open. */
  public isOpen: boolean = false;
  /** True while an order is being placed, so the bag must not change. */
  public isLocked: boolean = false;
  private items: CartLine[] = this.read();

  /**
   * @returns The lines, oldest first.
   */
  public get lines(): readonly CartLine[] {
    return this.items;
  }

  /**
   * @returns Number of articles in the bag.
   */
  public get count(): number {
    return this.items.reduce((sum: number, line: CartLine): number => sum + line.quantity, 0);
  }

  /**
   * Adds up the bag. Amounts in different currencies are never added together.
   *
   * @returns One total for each currency.
   */
  public get totals(): CartTotal[] {
    const totals: Map<string, number> = new Map();
    for (const line of this.items) {
      const sum: number = totals.get(line.currency) ?? 0;
      totals.set(line.currency, toMoney(sum + line.price * line.quantity));
    }
    return [...totals].map(([currency, amount]): CartTotal => ({ currency, amount }));
  }

  /**
   * Adds a product and opens the bag.
   *
   * @param product The product.
   * @param variant The chosen variant. Defaults to the only one there is.
   * @param quantity How many to add.
   * @returns `false` if it can't be bought: no price, or no variant chosen.
   */
  public add(
    product: ShopProduct,
    variant: ProductVariantResponse | null = null,
    quantity: number = 1,
  ): boolean {
    const chosen: ProductVariantResponse | null =
      variant ?? (product.variants?.length === 1 ? product.variants[0] : null);
    const price: number = chosen?.price ?? product.price;
    if (this.isLocked || !(price > 0) || (!chosen && (product.variants?.length ?? 0) > 1)) return false;

    const id: string = chosen ? `${product.id}:${chosen.id}` : product.id;
    const existing: CartLine | undefined = this.items.find((l: CartLine): boolean => l.id === id);
    this.items = this.items.filter((l: CartLine): boolean => l.id !== id);
    this.items.push({
      id,
      productId: product.id,
      name: product.name,
      option: variantLabel(chosen),
      brand: product.brand,
      price,
      currency: product.currencyCode ?? STORE_CURRENCY,
      sku: chosen?.sku ?? product.sku,
      image: product.primaryImage,
      isUnique: !!product.isUnique,
      quantity: this.limit(product.isUnique, (existing?.quantity ?? 0) + quantity),
      productVariantId: chosen?.id,
      jewelleryItemId: product.jewellery?.id,
    });
    this.save();
    this.isOpen = true;
    return true;
  }

  /**
   * Changes the quantity of a line. The line goes away when nothing is left.
   *
   * @param id Line ID.
   * @param change The change, such as +1 or -1.
   */
  public changeQuantity(id: string, change: number): void {
    const line: CartLine | undefined = this.items.find((l: CartLine): boolean => l.id === id);
    if (!line || this.isLocked) return;
    line.quantity = this.limit(line.isUnique, line.quantity + change);
    if (line.quantity <= 0) this.remove(id);
    else this.save();
  }

  /**
   * Removes a line.
   *
   * @param id Line ID.
   */
  public remove(id: string): void {
    if (this.isLocked) return;
    this.items = this.items.filter((l: CartLine): boolean => l.id !== id);
    this.save();
  }

  /**
   * Empties the bag.
   */
  public clear(): void {
    if (this.isLocked) return;
    this.items = [];
    this.save();
  }

  /**
   * Limits a quantity to what one line can have.
   *
   * @param isUnique Whether there is only one of it.
   * @param quantity The wanted quantity.
   * @returns The allowed quantity.
   */
  private limit(isUnique: boolean | undefined, quantity: number): number {
    return Math.min(quantity, isUnique ? 1 : MAX_QUANTITY);
  }

  /**
   * Reads the saved bag.
   *
   * @returns The lines, or none if nothing usable is saved.
   */
  private read(): CartLine[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? '[]');
      return Array.isArray(saved)
        ? saved.filter((l: CartLine): boolean => !!l?.id && l.price > 0 && l.quantity > 0)
        : [];
    } catch {
      return [];
    }
  }

  /**
   * Saves the bag. Without storage it only lasts until a reload.
   */
  private save(): void {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(this.items));
    } catch (err: unknown) {
      console.warn('[CartService] Could not save the bag:', err);
    }
  }
}
