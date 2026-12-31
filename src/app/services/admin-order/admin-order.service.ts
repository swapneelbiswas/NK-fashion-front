import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminOrderQuery,
  OrderResponse,
  PagedAdminOrders,
  UpdateOrderDeliveryRequest,
} from '@models/nk-fashion.model';
import { toParams } from '@utils/http-params';

/** Order management for administrators. */
@Injectable({ providedIn: 'root' })
export class AdminOrderService {
  private readonly apiUrl: string = '/api/admin/orders';

  constructor(private readonly http: HttpClient) {}

  /**
   * Searches the orders.
   *
   * @param query Optional filters.
   * @returns Observable emitting one page of orders.
   */
  public getOrders(query?: AdminOrderQuery): Observable<PagedAdminOrders> {
    return this.http.get<PagedAdminOrders>(`${this.apiUrl}`, {
      withCredentials: true,
      params: toParams(query),
    });
  }

  /**
   * Gets an order with its lines.
   *
   * @param id Record identifier.
   * @returns Observable emitting the order.
   */
  public getOrderById(id: number): Observable<OrderResponse> {
    return this.http.get<OrderResponse>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }

  /**
   * Confirms an order and reserves its stock.
   *
   * @param id Record identifier.
   * @returns Observable emitting the changed order.
   */
  public confirm(id: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/${id}/confirm`, {}, { withCredentials: true });
  }

  /**
   * Marks an order as being prepared.
   *
   * @param id Record identifier.
   * @returns Observable emitting the changed order.
   */
  public process(id: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/${id}/process`, {}, { withCredentials: true });
  }

  /**
   * Completes an order and takes its stock.
   *
   * @param id Record identifier.
   * @returns Observable emitting the changed order.
   */
  public complete(id: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/${id}/complete`, {}, { withCredentials: true });
  }

  /**
   * Cancels an order and releases its stock.
   *
   * @param id Record identifier.
   * @param reason Why it is cancelled.
   * @returns Observable emitting the changed order.
   */
  public cancel(id: number, reason: string): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/${id}/cancel`, { reason }, { withCredentials: true });
  }

  /**
   * Saves the delivery and tracking details.
   *
   * @param id Record identifier.
   * @param payload The data to send.
   * @returns Observable emitting the changed order.
   */
  public updateDelivery(
    id: number,
    payload: UpdateOrderDeliveryRequest,
  ): Observable<OrderResponse> {
    return this.http.put<OrderResponse>(`${this.apiUrl}/${id}/delivery`, payload, { withCredentials: true });
  }
}
