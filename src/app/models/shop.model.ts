import { JewelleryItemResponse, ProductType, ProductVariantResponse } from '@models/nk-fashion.model';

/** Product as the shop shows it, from the API or from products.json. */
export interface ShopProduct {
  /** API product ID, `piece-<id>` for one jewellery piece, or `demo-<id>`. */
  id: string;
  name: string;
  category: string;
  brand: string;
  /** Lowest price. 0 when the product has no price yet, so it can't be bought. */
  price: number;
  /** True when some options cost more than `price`. */
  hasPriceRange?: boolean;
  currencyCode?: string;
  sku: string;
  primaryImage: string;
  secondaryImage: string;
  /** All photos, the main one first. */
  images: string[];
  description: string;
  productType?: ProductType;
  categoryIds?: number[];
  isFeatured?: boolean;
  /** A single tracked piece: at most one can be bought. */
  isUnique?: boolean;
  /** Active variants. */
  variants?: ProductVariantResponse[];
  /** The tracked piece this product stands for. */
  jewellery?: JewelleryItemResponse;
}

/** Line of the shopping bag. */
export interface CartLine {
  /** One line per product and variant. */
  id: string;
  productId: string;
  name: string;
  /** Chosen size and colour. */
  option: string | null;
  brand: string;
  price: number;
  currency: string;
  sku: string;
  image: string;
  isUnique: boolean;
  quantity: number;
  /** Set for products from the API. */
  productVariantId?: number;
  jewelleryItemId?: number;
}

/** Total of the bag in one currency. */
export interface CartTotal {
  currency: string;
  amount: number;
}
