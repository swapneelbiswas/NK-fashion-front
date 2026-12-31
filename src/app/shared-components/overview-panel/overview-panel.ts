import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  DashboardOverviewResponse,
  DashboardPeriod,
  LowStockResponse,
  RecentOrderResponse,
  TopSellingProductResponse,
} from '@models/nk-fashion.model';
import { AdminDashboardService } from '@services/admin-dashboard/admin-dashboard.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { MoneyPipe } from '@utils/money';
import { PanelBase } from '@utils/panel-base';

const DAY_MS: number = 86_400_000;

/** Everything the panel shows. */
interface OverviewData {
  overview: DashboardOverviewResponse;
  recent: RecentOrderResponse[];
  lowStock: LowStockResponse[];
  top: TopSellingProductResponse[];
}

/** Sales figures, recent orders, low stock and best sellers for administrators. */
@Component({
  selector: 'app-overview-panel',
  standalone: true,
  imports: [DatePipe, FormsModule, MoneyPipe, PanelStatus],
  templateUrl: './overview-panel.html',
  styleUrl: './overview-panel.scss',
})
export class OverviewPanel extends PanelBase implements OnInit {
  public days: number = 30;
  public data: OverviewData | null = null;

  constructor(
    cd: ChangeDetectorRef,
    private readonly dashboard: AdminDashboardService,
  ) {
    super(cd);
  }

  /**
   * Loads the figures.
   */
  public ngOnInit(): void {
    this.reload();
  }

  /**
   * Loads the figures for the chosen period.
   */
  public reload(): void {
    const now: number = Date.now();
    const period: DashboardPeriod = {
      fromUtc: new Date(now - this.days * DAY_MS).toISOString(),
      toUtc: new Date(now).toISOString(),
    };
    this.load(
      forkJoin({
        overview: this.dashboard.getOverview(period),
        recent: this.dashboard.getRecentOrders(),
        lowStock: this.dashboard.getLowStock(),
        top: this.dashboard.getTopProducts(period, 5),
      }),
      (data: OverviewData): void => {
        this.data = data;
      },
    );
  }
}
