import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CustomerOrderDetailResponse,
  CustomerProfileResponse,
  PagedCustomerOrders,
} from '@models/nk-fashion.model';
import { AccountService } from '@services/account/account.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { MoneyPipe } from '@utils/money';
import { PanelBase } from '@utils/panel-base';

/** The signed-in customer's orders, or their details and address. */
@Component({
  selector: 'app-customer-account',
  standalone: true,
  imports: [DatePipe, FormsModule, MoneyPipe, PanelStatus],
  templateUrl: './customer-account.html',
  styleUrl: './customer-account.scss',
})
export class CustomerAccount extends PanelBase implements OnInit {
  @Input({ required: true }) public view!: 'orders' | 'profile';
  public orders: PagedCustomerOrders | null = null;
  public order: CustomerOrderDetailResponse | null = null;
  public profile: CustomerProfileResponse | null = null;

  constructor(
    cd: ChangeDetectorRef,
    private readonly account: AccountService,
  ) {
    super(cd);
  }

  /**
   * Loads the orders or the profile.
   */
  public ngOnInit(): void {
    if (this.view === 'orders') {
      this.loadOrders(1);
      return;
    }
    this.load(this.account.getProfile(), (profile: CustomerProfileResponse): void => {
      this.profile = profile;
    });
  }

  /**
   * Loads a page of orders.
   *
   * @param page Page number.
   */
  public loadOrders(page: number): void {
    this.load(this.account.getOrders(page), (orders: PagedCustomerOrders): void => {
      this.orders = orders;
    });
  }

  /**
   * Shows an order with its lines.
   *
   * @param id Order identifier.
   */
  public open(id: number): void {
    this.load(this.account.getOrderById(id), (order: CustomerOrderDetailResponse): void => {
      this.order = order;
    });
  }

  /**
   * Saves the profile. The API clears fields that are left out, so all are sent.
   */
  public saveProfile(): void {
    const p: CustomerProfileResponse | null = this.profile;
    if (!p) return;
    if (!p.firstName.trim() || !p.lastName.trim()) {
      this.error = 'Enter your first and last name.';
      return;
    }
    this.save(
      this.account.updateProfile({
        firstName: p.firstName,
        lastName: p.lastName,
        addressLine1: p.addressLine1,
        addressLine2: p.addressLine2,
        suburb: p.suburb,
        state: p.state,
        postcode: p.postcode,
        country: p.country,
      }),
      'Your details were saved.',
      (): void => undefined,
    );
  }
}
