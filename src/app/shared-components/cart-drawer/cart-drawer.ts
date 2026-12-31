import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, EventEmitter, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { concat, finalize, map, Observable, toArray } from 'rxjs';
import { environment } from '@env/environment';
import { CustomerProfileResponse, OrderResponse } from '@models/nk-fashion.model';
import { DeliveryDetails, ShopOrder } from '@models/order.model';
import { CartLine, CartTotal } from '@models/shop.model';
import { AccountService } from '@services/account/account.service';
import { AuthStateService } from '@services/auth/auth-state';
import { CartService } from '@services/cart/cart.service';
import { OrderService } from '@services/order/order.service';
import { PriceChangedError, StoreOrderService } from '@services/store-order/store-order.service';
import { apiErrorMessage } from '@utils/api-error';
import { MoneyPipe, STORE_CURRENCY } from '@utils/money';

const COUNTRY: string = 'Australia';

/** What the shopper sees after ordering. */
export interface PlacedOrder {
  orderNumber: string;
  total: number;
  currency: string;
}

/**
 * The shopping bag with the checkout, used by all shop pages. Products from the
 * API are ordered through the API. Example products can only be ordered where
 * `environment.mock_data` allows demo orders.
 */
@Component({
  selector: 'app-cart-drawer',
  standalone: true,
  imports: [FormsModule, MoneyPipe, RouterLink],
  templateUrl: './cart-drawer.html',
  styleUrl: './cart-drawer.scss',
})
export class CartDrawer {
  /** Emits the lines of an order that was just placed. */
  @Output() public readonly ordered: EventEmitter<CartLine[]> = new EventEmitter<CartLine[]>();

  public showCheckout: boolean = false;
  public checkoutError: string | null = null;
  public placedOrders: PlacedOrder[] = [];
  /** True when the placed orders are only saved on this device. */
  public isDemoOrder: boolean = false;
  public delivery: DeliveryDetails = {
    name: String(),
    phone: String(),
    address: String(),
    suburb: String(),
    state: String(),
    postcode: String(),
    country: COUNTRY,
  };

  constructor(
    public readonly cart: CartService,
    private readonly cd: ChangeDetectorRef,
    private readonly demoOrders: OrderService,
    private readonly storeOrders: StoreOrderService,
    private readonly account: AccountService,
    private readonly authState: AuthStateService,
  ) {}

  /**
   * Whether every product in the bag comes from the API, so it can be ordered there.
   *
   * @returns `false` if there is an example product or another currency.
   */
  private get isLive(): boolean {
    return this.cart.lines.every(
      (line: CartLine): boolean =>
        !!(line.productVariantId || line.jewelleryItemId) && line.currency === STORE_CURRENCY,
    );
  }

  /**
   * @returns Whether the bag can be ordered online.
   */
  public get canOrder(): boolean {
    return this.isLive || environment.mock_data;
  }

  /**
   * Closes the drawer. The confirmation of an order is not shown again.
   */
  public close(): void {
    this.cart.isOpen = false;
    this.placedOrders = [];
  }

  /**
   * Empties the bag.
   */
  public clear(): void {
    this.cart.clear();
    this.showCheckout = false;
  }

  /**
   * Opens the delivery form, filled in for a signed-in customer.
   */
  public startCheckout(): void {
    this.checkoutError = null;
    this.showCheckout = true;
    if (this.authState.role !== 'customer') return;

    this.delivery.name ||= this.authState.get()?.user_name ?? String();
    if (environment.mock_auth) return;
    this.account.getProfile().subscribe({
      next: (profile: CustomerProfileResponse): void => {
        this.delivery.phone ||= profile.phoneNumber ?? String();
        if (!this.delivery.address) {
          this.delivery.address = [profile.addressLine1, profile.addressLine2].filter(Boolean).join(', ');
          this.delivery.suburb = profile.suburb ?? String();
          this.delivery.state = profile.state ?? String();
          this.delivery.postcode = profile.postcode ?? String();
          this.delivery.country = profile.country || COUNTRY;
        }
        this.cd.detectChanges();
      },
      // The form can still be filled in by hand.
      error: (err: unknown): void => console.warn('[CartDrawer] Could not load the profile:', err),
    });
  }

  /**
   * Places the order.
   */
  public placeOrder(): void {
    if (this.cart.isLocked || !this.canOrder || this.cart.lines.length === 0) return;

    const delivery: DeliveryDetails = { ...this.delivery };
    for (const field of Object.keys(delivery) as Array<keyof DeliveryDetails>) {
      delivery[field] = delivery[field].trim();
    }
    this.checkoutError = this.deliveryProblem(delivery);
    if (this.checkoutError) return;

    const lines: CartLine[] = [...this.cart.lines];
    const isLive: boolean = this.isLive;
    this.cart.isLocked = true;
    (isLive ? this.orderFromStore(lines, delivery) : this.orderDemo(lines, delivery))
      .pipe(
        finalize((): void => {
          this.cart.isLocked = false;
          this.cd.detectChanges();
        }),
      )
      .subscribe({
        next: (placed: PlacedOrder[]): void => {
          this.cart.isLocked = false;
          this.clear();
          this.isDemoOrder = !isLive;
          this.placedOrders = placed;
          this.ordered.emit(lines);
        },
        error: (err: unknown): void => {
          console.error('[CartDrawer] Could not place the order:', err);
          this.checkoutError = this.orderProblem(err);
        },
      });
  }

  /**
   * Checks the delivery details.
   *
   * @param delivery The details.
   * @returns What is wrong, or `null`.
   */
  private deliveryProblem(delivery: DeliveryDetails): string | null {
    if (Object.values(delivery).some((value: string): boolean => !value)) {
      return 'Fill in all delivery details.';
    }
    if (!/^\+?[\d\s()-]{7,20}$/.test(delivery.phone)) return 'Enter a valid phone number.';
    if (delivery.country.toLowerCase() === COUNTRY.toLowerCase() && !/^\d{4}$/.test(delivery.postcode)) {
      return 'Enter a four-digit postcode.';
    }
    return null;
  }

  /**
   * Explains why an order failed.
   *
   * @param err The error.
   * @returns The message.
   */
  private orderProblem(err: unknown): string {
    if (err instanceof PriceChangedError) {
      return 'A price has changed since you filled your bag. Remove the items and add them again.';
    }
    if (err instanceof HttpErrorResponse && err.status === 409) {
      return `${apiErrorMessage(err, 'An item is sold out.')} No single store has everything in your bag, so try fewer items.`;
    }
    return 'Your order could not be placed. Please try again.';
  }

  /**
   * Orders through the API.
   *
   * @param lines What is ordered.
   * @param delivery Where it goes.
   * @returns Observable emitting the order.
   */
  private orderFromStore(lines: CartLine[], delivery: DeliveryDetails): Observable<PlacedOrder[]> {
    return this.storeOrders
      .placeOnline(
        {
          customerId: this.authState.get()?.customer_id,
          items: lines.map((line: CartLine) => ({
            productVariantId: line.productVariantId,
            jewelleryItemId: line.jewelleryItemId,
            quantity: line.quantity,
          })),
          // The API has no fields for the recipient, and guests have no record.
          notes: `Deliver to ${delivery.name}, phone ${delivery.phone}. Cash on delivery.`,
          shippingAddressLine1: delivery.address,
          shippingSuburb: delivery.suburb,
          shippingState: delivery.state,
          shippingPostcode: delivery.postcode,
          shippingCountry: delivery.country,
        },
        this.cart.totals[0].amount,
      )
      .pipe(
        map((order: OrderResponse): PlacedOrder[] => [
          { orderNumber: order.orderNumber, total: order.grandTotal, currency: order.currencyCode },
        ]),
      );
  }

  /**
   * Saves demo orders on this device, one for each currency in the bag.
   *
   * @param lines What is ordered.
   * @param delivery Where it goes.
   * @returns Observable emitting the orders.
   */
  private orderDemo(lines: CartLine[], delivery: DeliveryDetails): Observable<PlacedOrder[]> {
    const loginId: string | null =
      this.authState.role === 'customer' ? (this.authState.get()?.login_id ?? null) : null;
    const orders: Array<Observable<ShopOrder>> = this.cart.totals.map(
      ({ currency }: CartTotal): Observable<ShopOrder> =>
        this.demoOrders.place({
          loginId,
          delivery,
          currency,
          items: lines
            .filter((line: CartLine): boolean => line.currency === currency)
            .map((line: CartLine) => ({
              name: line.option ? `${line.name} (${line.option})` : line.name,
              qty: line.quantity,
              price: line.price,
              sku: line.sku,
            })),
        }),
    );
    return concat(...orders).pipe(toArray());
  }
}
