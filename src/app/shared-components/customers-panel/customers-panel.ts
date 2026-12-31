import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CustomerQuery, CustomerResponse } from '@models/nk-fashion.model';
import { CustomerService } from '@services/customer/customer.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { PanelBase } from '@utils/panel-base';

/** Customer records, for administrators. */
@Component({
  selector: 'app-customers-panel',
  standalone: true,
  imports: [FormsModule, PanelStatus],
  templateUrl: './customers-panel.html',
  styleUrl: './customers-panel.scss',
})
export class CustomersPanel extends PanelBase implements OnInit {
  public query: CustomerQuery & { page: number; pageSize: number } = { page: 1, pageSize: 20 };
  public customers: CustomerResponse[] | null = null;

  constructor(
    cd: ChangeDetectorRef,
    private readonly customerService: CustomerService,
  ) {
    super(cd);
  }

  /**
   * Loads the first customers.
   */
  public ngOnInit(): void {
    this.search();
  }

  /**
   * Loads a page of the customers that match the search.
   *
   * @param page Page number.
   */
  public search(page: number = 1): void {
    this.query.page = page;
    this.load(this.customerService.getCustomers(this.query), (customers: CustomerResponse[]): void => {
      this.customers = customers;
    });
  }
}
