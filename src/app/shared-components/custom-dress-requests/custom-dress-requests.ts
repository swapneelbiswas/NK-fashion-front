import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { map, Observable, of, switchMap } from 'rxjs';
import {
  CreateCustomDressOrderRequest,
  CustomDressMeasurement,
  CustomDressOrderResponse,
} from '@models/nk-fashion.model';
import { CustomDressService } from '@services/custom-dress/custom-dress.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { MoneyPipe } from '@utils/money';
import { PanelBase } from '@utils/panel-base';

const MEASUREMENTS: string[] = ['Bust', 'Waist', 'Hips', 'Shoulder', 'Length'];

/** The signed-in customer's made-to-measure requests. */
@Component({
  selector: 'app-custom-dress-requests',
  standalone: true,
  imports: [DatePipe, FormsModule, MoneyPipe, PanelStatus],
  templateUrl: './custom-dress-requests.html',
  styleUrl: './custom-dress-requests.scss',
})
export class CustomDressRequests extends PanelBase implements OnInit {
  public readonly sizes: string[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  public readonly today: string = new Date().toISOString().slice(0, 10);
  public orders: CustomDressOrderResponse[] | null = null;
  public form: CreateCustomDressOrderRequest | null = null;
  public files: File[] = [];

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
   * Loads the customer's requests.
   */
  public reload(): void {
    this.load(this.customDress.getOrders(), (orders: CustomDressOrderResponse[]): void => {
      this.orders = orders;
    });
  }

  /**
   * Opens an empty form.
   */
  public start(): void {
    this.files = [];
    this.form = {
      outfitType: String(),
      measurementType: 'StandardSize',
      standardSize: 'M',
      measurements: MEASUREMENTS.map(
        (measurementName: string): CustomDressMeasurement => ({ measurementName, value: 0, unit: 'cm' }),
      ),
    };
  }

  /**
   * Keeps the chosen pictures until the request is sent.
   *
   * @param event Change event of the file input.
   */
  public chooseFiles(event: Event): void {
    this.files = [...((event.target as HTMLInputElement).files ?? [])];
  }

  /**
   * Sends the request, then its pictures.
   */
  public submit(): void {
    const form: CreateCustomDressOrderRequest | null = this.form;
    if (!form) return;

    const isStandard: boolean = form.measurementType === 'StandardSize';
    const measurements: CustomDressMeasurement[] = isStandard
      ? []
      : form.measurements.filter((m: CustomDressMeasurement): boolean => m.value > 0);
    if (!form.outfitType.trim()) {
      this.error = 'Enter what we should make.';
      return;
    }
    if (!isStandard && measurements.length === 0) {
      this.error = 'Enter at least one measurement.';
      return;
    }

    const files: File[] = this.files;
    this.save(
      this.customDress
        .createOrder({
          ...form,
          standardSize: isStandard ? form.standardSize : null,
          requiredDateUtc: form.requiredDateUtc || null,
          measurements,
        })
        .pipe(
          switchMap((order: CustomDressOrderResponse): Observable<unknown> => {
            // The request exists now. Sending the form again would create a second one.
            this.form = null;
            return files.length > 0
              ? this.customDress.uploadImages(order.id, files).pipe(map((): null => null))
              : of(null);
          }),
        ),
      'Your request was sent. We will quote you a price.',
      (): void => this.reload(),
    );
  }

  /**
   * Accepts or rejects the quoted price.
   *
   * @param order The request.
   * @param accept `true` to accept.
   */
  public answer(order: CustomDressOrderResponse, accept: boolean): void {
    this.save(
      this.customDress.answerQuotation(order.id, accept),
      accept ? 'You accepted the price.' : 'You rejected the price.',
      (): void => this.reload(),
    );
  }
}
