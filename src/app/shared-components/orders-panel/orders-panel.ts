import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import {
  AdminOrderQuery,
  OrderChannel,
  OrderResponse,
  OrderStatus,
  PagedAdminOrders,
  UpdateOrderDeliveryRequest,
} from '@models/nk-fashion.model';
import { AdminOrderService } from '@services/admin-order/admin-order.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { MoneyPipe } from '@utils/money';
import { PanelBase } from '@utils/panel-base';

type OrderStep = 'confirm' | 'process' | 'complete' | 'cancel';

/** Steps the API allows from each status. */
const NEXT_STEPS: Record<OrderStatus, OrderStep[]> = {
  Draft: ['confirm', 'cancel'],
  PendingPayment: ['confirm', 'cancel'],
  Confirmed: ['process', 'complete', 'cancel'],
  Processing: ['complete', 'cancel'],
  Completed: [],
  Cancelled: [],
};

/** All orders, for administrators. */
@Component({
  selector: 'app-orders-panel',
  standalone: true,
  imports: [DatePipe, FormsModule, MoneyPipe, PanelStatus],
  templateUrl: './orders-panel.html',
  styleUrl: './orders-panel.scss',
})
export class OrdersPanel extends PanelBase implements OnInit {
  public readonly statuses: OrderStatus[] = Object.keys(NEXT_STEPS) as OrderStatus[];
  public readonly channels: OrderChannel[] = ['Online', 'POS', 'Admin'];
  public query: AdminOrderQuery = { page: 1, pageSize: 20 };
  public orders: PagedAdminOrders | null = null;

  public order: OrderResponse | null = null;
  public delivery: UpdateOrderDeliveryRequest = { requiresDelivery: true };
  public cancelReason: string = String();

  constructor(
    cd: ChangeDetectorRef,
    private readonly orderService: AdminOrderService,
  ) {
    super(cd);
  }

  /**
   * Loads the newest orders.
   */
  public ngOnInit(): void {
    this.search();
  }

  /**
   * Loads a page of the orders that match the filters.
   *
   * @param page Page number.
   */
  public search(page: number = 1): void {
    this.query.page = page;
    this.load(this.orderService.getOrders(this.query), (orders: PagedAdminOrders): void => {
      this.orders = orders;
    });
  }

  /**
   * Shows an order.
   *
   * @param id Order identifier.
   */
  public open(id: number): void {
    this.message = null;
    this.load(this.orderService.getOrderById(id), (order: OrderResponse): void => this.show(order));
  }

  /**
   * Steps that can be taken with the open order.
   *
   * @returns The steps.
   */
  public get steps(): OrderStep[] {
    return this.order ? NEXT_STEPS[this.order.status] : [];
  }

  /**
   * Moves the open order on.
   *
   * @param step The step.
   */
  public take(step: OrderStep): void {
    const order: OrderResponse | null = this.order;
    if (!order) return;
    if (step === 'cancel' && !this.cancelReason.trim()) {
      this.error = 'Enter a reason for cancelling.';
      return;
    }
    const request: Observable<OrderResponse> =
      step === 'cancel'
        ? this.orderService.cancel(order.id, this.cancelReason.trim())
        : this.orderService[step](order.id);
    this.save(request, `Order ${order.orderNumber} was updated.`, (updated: OrderResponse): void => {
      this.show(updated);
      this.search(this.query.page);
    });
  }

  /**
   * Saves the tracking details of the open order.
   */
  public saveDelivery(): void {
    if (!this.order) return;
    this.save(
      this.orderService.updateDelivery(this.order.id, this.delivery),
      'The delivery details were saved.',
      (updated: OrderResponse): void => this.show(updated),
    );
  }

  /**
   * Shows an order and fills in its delivery details.
   *
   * @param order The order.
   */
  private show(order: OrderResponse): void {
    this.order = order;
    this.cancelReason = String();
    this.delivery = {
      requiresDelivery: order.requiresDelivery,
      trackingProvider: order.trackingProvider,
      trackingNumber: order.trackingNumber,
      trackingUrl: order.trackingUrl,
    };
  }
}
