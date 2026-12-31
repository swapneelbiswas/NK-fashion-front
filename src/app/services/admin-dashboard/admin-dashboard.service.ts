import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  DailySalesResponse,
  DashboardOverviewResponse,
  DashboardPeriod,
  LowStockResponse,
  RecentOrderResponse,
  TopSellingProductResponse,
} from '@models/nk-fashion.model';
import { toParams } from '@utils/http-params';

/** Sales and stock figures for administrators. */
@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly apiUrl: string = '/api/admin/dashboard';

  constructor(private readonly http: HttpClient) {}

  /**
   * Gets the main figures.
   *
   * @param period Optional period.
   * @returns Observable emitting the figures.
   */
  public getOverview(period?: DashboardPeriod): Observable<DashboardOverviewResponse> {
    return this.http.get<DashboardOverviewResponse>(`${this.apiUrl}/overview`, {
      withCredentials: true,
      params: toParams(period),
    });
  }

  /**
   * Gets the sales per day.
   *
   * @param period Optional period.
   * @returns Observable emitting one entry per day with sales.
   */
  public getSales(period?: DashboardPeriod): Observable<DailySalesResponse[]> {
    return this.http.get<DailySalesResponse[]>(`${this.apiUrl}/sales`, {
      withCredentials: true,
      params: toParams(period),
    });
  }

  /**
   * Gets the newest orders.
   *
   * @param take How many to return.
   * @returns Observable emitting the orders.
   */
  public getRecentOrders(take: number = 10): Observable<RecentOrderResponse[]> {
    return this.http.get<RecentOrderResponse[]>(`${this.apiUrl}/recent-orders`, {
      withCredentials: true,
      params: toParams({ take }),
    });
  }

  /**
   * Gets the variants that are running out.
   *
   * @param threshold Highest quantity that counts as low.
   * @returns Observable emitting the variants.
   */
  public getLowStock(threshold: number = 5): Observable<LowStockResponse[]> {
    return this.http.get<LowStockResponse[]>(`${this.apiUrl}/low-stock`, {
      withCredentials: true,
      params: toParams({ threshold }),
    });
  }

  /**
   * Gets the best-selling products.
   *
   * @param period Optional period.
   * @param take How many to return.
   * @returns Observable emitting the products.
   */
  public getTopProducts(
    period?: DashboardPeriod,
    take: number = 10,
  ): Observable<TopSellingProductResponse[]> {
    return this.http.get<TopSellingProductResponse[]>(`${this.apiUrl}/top-products`, {
      withCredentials: true,
      params: toParams({ ...period, take }),
    });
  }
}
