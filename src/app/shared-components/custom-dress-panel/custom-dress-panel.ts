import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CustomDressOrderResponse,
  CustomDressOrderStatus,
  CustomDressQuotationRequest,
} from '@models/nk-fashion.model';
import { CustomDressService } from '@services/custom-dress/custom-dress.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { MoneyPipe } from '@utils/money';
import { PanelBase } from '@utils/panel-base';

/** The next status the API allows. The customer decides on a quotation. */
const NEXT_STATUS: Partial<Record<CustomDressOrderStatus, CustomDressOrderStatus>> = {
  Approved: 'InProduction',
  DepositPaid: 'InProduction',
  InProduction: 'ReadyForCollection',
  ReadyForCollection: 'Completed',
};

/** Made-to-measure requests of all customers, for administrators. */
@Component({
  selector: 'app-custom-dress-panel',
  standalone: true,
  imports: [DatePipe, FormsModule, MoneyPipe, PanelStatus],
  templateUrl: './custom-dress-panel.html',
  styleUrl: './custom-dress-panel.scss',
})
export class CustomDressPanel extends PanelBase implements OnInit {
  public readonly nextStatus: typeof NEXT_STATUS = NEXT_STATUS;
  public orders: CustomDressOrderResponse[] | null = null;
  public quoted: CustomDressOrderResponse | null = null;
  public quotation: CustomDressQuotationRequest = { quotedPrice: 0, requiresDeposit: false };

  constructor(
    cd: ChangeDetectorRef,
    private readonly customDress: CustomDressService,
  ) {
    super(cd);
  }

  /**
   * Loads the requests.
   */
  public ngOnInit(): void {
    this.reload();
  }

  /**
   * Loads all requests.
   */
  public reload(): void {
    this.load(this.customDress.getAllOrders(), (orders: CustomDressOrderResponse[]): void => {
      this.orders = orders;
    });
  }

  /**
   * Checks whether a price can be quoted.
   *
   * @param order The request.
   * @returns `true` for a request that wasn't quoted yet.
   */
  public canQuote(order: CustomDressOrderResponse): boolean {
    return order.status === 'Submitted' || order.status === 'UnderReview';
  }

  /**
   * Opens the quotation form.
   *
   * @param order The request.
   */
  public startQuotation(order: CustomDressOrderResponse): void {
    this.quoted = order;
    this.quotation = { quotedPrice: 0, requiresDeposit: false, depositPercentage: 50 };
  }

  /**
   * Sends the price to the customer.
   */
  public sendQuotation(): void {
    if (!this.quoted) return;
    if (!(this.quotation.quotedPrice > 0)) {
      this.error = 'Enter a price above zero.';
      return;
    }
    const { requiresDeposit, depositPercentage }: CustomDressQuotationRequest = this.quotation;
    this.save(
      this.customDress.sendQuotation(this.quoted.id, {
        ...this.quotation,
        // The API refuses a deposit value when no deposit is required.
        depositPercentage: requiresDeposit ? depositPercentage : null,
      }),
      'The quotation was sent.',
      (): void => {
        this.quoted = null;
        this.reload();
      },
    );
  }

  /**
   * Moves a request to its next status.
   *
   * @param order The request.
   * @param status The next status.
   */
  public advance(order: CustomDressOrderResponse, status: CustomDressOrderStatus): void {
    this.save(this.customDress.updateStatus(order.id, status), 'The request was updated.', (): void =>
      this.reload(),
    );
  }
}
