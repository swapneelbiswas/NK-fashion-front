import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Data, RouterModule } from '@angular/router';
import { environment } from '@env/environment';
import { ShopOrder } from '@models/order.model';
import { ShopProduct } from '@models/shop.model';
import { AuthStateService } from '@services/auth/auth-state';
import { CartService } from '@services/cart/cart.service';
import { OrderService } from '@services/order/order.service';
import { CustomDressRequests } from '@shared-components/custom-dress-requests/custom-dress-requests';
import { CustomerAccount } from '@shared-components/customer-account/customer-account';
import { PortalHeader } from '@shared-components/portal-header/portal-header';
import { Sidebar } from '@shared-components/sidebar/sidebar';
import { LOYALTY_POINT_VALUE, MoneyPipe } from '@utils/money';

export type CustomerTab = 'orders' | 'addresses' | 'wishlist' | 'loyalty' | 'custom-dress';

export interface AddressItem {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  postalCode: string;
  prefecture: string;
  city: string;
  street: string;
  isDefault: boolean;
}

export interface WishlistItem {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  image: string;
  inStock: boolean;
}

export interface LoyaltyLedgerItem {
  id: string;
  type: 'Earned' | 'Redeemed';
  points: number;
  description: string;
  date: string;
}

/** Tab each page key opens; any other page opens the first tab. */
const PAGE_TABS: Record<string, CustomerTab> = {
  'option-list': 'wishlist',
  'invoice-confirmation-list': 'addresses',
};

/**
 * Customer Portal component.
 * Allows registered buyers to track order delivery timelines, manage address listings,
 * examine wishlists, and track NK Loyalty Rewards.
 */
@Component({
  selector: 'app-customer-portal',
  standalone: true,
  imports: [CommonModule, CustomDressRequests, CustomerAccount, FormsModule, RouterModule, MoneyPipe, PortalHeader, Sidebar],
  templateUrl: './portal.html',
  styleUrls: ['./portal.scss'],
})
export class CustomerPortal implements OnInit {
  public activeTab: CustomerTab = 'orders';
  /** True with real accounts. The wishlist and loyalty points are examples only. */
  public readonly isLive: boolean = !environment.mock_auth;
  public customerName = 'Siddharth Roy';
  public loyaltyId = 'NK-CUST-102';
  public loyaltyTier: 'Silver' | 'Gold' | 'Platinum' = 'Gold';
  public loyaltyPoints = 450;
  /** Dollars that one point is worth. */
  public readonly pointValue: number = LOYALTY_POINT_VALUE;
  public toastMessage: string | null = null;

  // Orders
  public orders: ShopOrder[] = [];

  // Addresses
  public addresses: AddressItem[] = [
    { id: '1', label: 'Home Address', recipientName: 'Siddharth Roy', phone: '+91 98300 12345', postalCode: '700016', prefecture: 'West Bengal', city: 'Kolkata', street: '12A, Park Street', isDefault: true },
    { id: '2', label: 'Office Address', recipientName: 'Siddharth Roy', phone: '+91 98300 54321', postalCode: '700091', prefecture: 'West Bengal', city: 'Kolkata', street: 'Block EP & GP, Sector V, Salt Lake', isDefault: false }
  ];

  // Wishlist
  public wishlistItems: WishlistItem[] = [
    { id: '1', name: '2 States - Designer Kurta+Dhoti Set', sku: 'NF-MEN-001', category: 'Men', price: 149, image: '/assets/images/store/kurta-silk.svg', inStock: true },
    { id: '2', name: 'Lal Sada Bengali Couple Matching Set', sku: 'NF-COP-001', category: 'Couples', price: 329, image: '/assets/images/store/couple-red.svg', inStock: true }
  ];

  // Loyalty Ledger
  public loyaltyLedger: LoyaltyLedgerItem[] = [
    { id: '1', type: 'Earned', points: 150, description: 'Purchase Rewards on Order #NF-2026-8809', date: '2026-08-28' },
    { id: '2', type: 'Earned', points: 300, description: 'Festive Season Member Bonus', date: '2026-08-20' },
    { id: '3', type: 'Redeemed', points: 200, description: 'Discount Voucher Redeemed at Park St Store', date: '2026-08-10' }
  ];

  // Forms
  public showAddAddress = false;
  public newAddress: AddressItem = { id: String(), label: String(), recipientName: String(), phone: String(), postalCode: String(), prefecture: 'West Bengal', city: 'Kolkata', street: String(), isDefault: false };

  constructor(
    private readonly route: ActivatedRoute,
    private readonly cd: ChangeDetectorRef,
    private readonly authState: AuthStateService,
    private readonly orderService: OrderService,
    private readonly cart: CartService,
  ) {}

  /**
   * Opens the tab that belongs to the current route and loads the customer's orders.
   */
  public ngOnInit(): void {
    this.route.data.subscribe((data: Data): void => {
      const tab: CustomerTab = PAGE_TABS[data['page']] ?? 'orders';
      this.switchTab(this.isLive && tab === 'wishlist' ? 'custom-dress' : tab);
      this.cd.markForCheck();
    });

    const loginId: string | undefined = this.authState.get()?.login_id;
    if (loginId && !this.isLive) {
      this.orderService.getOrders(loginId).subscribe((orders: ShopOrder[]): void => {
        this.orders = orders;
        this.cd.detectChanges();
      });
    }
  }

  /**
   * Switches the active tab view.
   * @param tab Target tab.
   */
  public switchTab(tab: CustomerTab): void {
    this.activeTab = tab;
  }

  /**
   * Adds a new shipping address.
   */
  public addAddress(): void {
    if (this.newAddress.label && this.newAddress.recipientName && this.newAddress.street) {
      this.newAddress.id = (this.addresses.length + 1).toString();
      if (this.newAddress.isDefault) {
        this.addresses.forEach(addr => addr.isDefault = false);
      }
      this.addresses.push({ ...this.newAddress });
      this.newAddress = { id: String(), label: String(), recipientName: String(), phone: String(), postalCode: String(), prefecture: 'West Bengal', city: 'Kolkata', street: String(), isDefault: false };
      this.showAddAddress = false;
      this.showToast('Shipping address added successfully.');
    }
  }

  /**
   * Sets default address.
   * @param id Target ID.
   */
  public setDefaultAddress(id: string): void {
    this.addresses.forEach(a => a.isDefault = a.id === id);
    this.showToast('Default address updated.');
  }

  /**
   * Deletes a shipping address.
   * @param id The address ID.
   */
  public deleteAddress(id: string): void {
    this.addresses = this.addresses.filter(addr => addr.id !== id);
    this.showToast('Address removed.');
  }

  /**
   * Removes an item from the wishlist.
   * @param id Wishlist item ID.
   */
  public removeFromWishlist(id: string): void {
    this.wishlistItems = this.wishlistItems.filter(item => item.id !== id);
    this.showToast('Item removed from wishlist.');
  }

  /**
   * Moves a wishlist item into active cart.
   * @param item Target wishlist item.
   */
  public moveToCart(item: WishlistItem): void {
    const product: ShopProduct = {
      ...item,
      id: `demo-${item.id}`,
      brand: 'NK Fashions',
      primaryImage: item.image,
      secondaryImage: item.image,
      images: [item.image],
      description: item.name,
    };
    this.cart.add(product);
    // The bag opens in the shop, not here.
    this.cart.isOpen = false;
    this.showToast(`"${item.name}" added to shopping bag!`);
  }

  /**
   * Displays temporary toast banner.
   * @param msg Message.
   */
  private showToast(msg: string): void {
    this.toastMessage = msg;
    setTimeout(() => {
      this.toastMessage = null;
    }, 3000);
  }
}
