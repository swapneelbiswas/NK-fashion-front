import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductType } from '@models/nk-fashion.model';
import { ShopProduct } from '@models/shop.model';
import { CartService } from '@services/cart/cart.service';
import { MoneyPipe } from '@utils/money';

/**
 * Product in a list, linked to its page.
 */
@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [MoneyPipe, RouterLink],
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
})
export class ProductCard {
  @Input({ required: true }) public product!: ShopProduct;

  constructor(public readonly cart: CartService) {}

  /**
   * @returns Whether this is jewellery that is sold by the piece.
   */
  public get isJewellery(): boolean {
    return this.product.productType === ProductType.Jewellery && !this.product.isUnique;
  }

  /**
   * @returns Whether a size, colour or piece must be chosen on the product's page first.
   */
  public get needsChoice(): boolean {
    return this.isJewellery || (this.product.variants?.length ?? 0) > 1;
  }
}
