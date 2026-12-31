import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CustomerOrderDetailResponse,
  CustomerProfileResponse,
  PagedCustomerOrders,
  UpdateCustomerProfileRequest,
} from '@models/nk-fashion.model';
import { toParams } from '@utils/http-params';

/** The signed-in customer's profile and orders. */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly apiUrl: string = '/api/account';

  constructor(private readonly http: HttpClient) {}

  /**
   * Gets the profile.
   *
   * @returns Observable emitting the profile.
   */
  public getProfile(): Observable<CustomerProfileResponse> {
    return this.http.get<CustomerProfileResponse>(`${this.apiUrl}/profile`, { withCredentials: true });
  }

  /**
   * Updates the profile. Address fields that are left out are cleared.
   *
   * @param payload The data to send.
   * @returns Observable emitting the API's confirmation.
   */
  public updateProfile(payload: UpdateCustomerProfileRequest): Observable<unknown> {
    return this.http.put<unknown>(`${this.apiUrl}/profile`, payload, { withCredentials: true });
  }

  /**
   * Lists the orders, without drafts.
   *
   * @param page Page number, from 1.
   * @param pageSize Rows per page.
   * @returns Observable emitting one page of orders.
   */
  public getOrders(page: number = 1, pageSize: number = 20): Observable<PagedCustomerOrders> {
    return this.http.get<PagedCustomerOrders>(`${this.apiUrl}/orders`, {
      withCredentials: true,
      params: toParams({ page, pageSize }),
    });
  }

  /**
   * Gets an order with its lines.
   *
   * @param id Record identifier.
   * @returns Observable emitting the order.
   */
  public getOrderById(id: number): Observable<CustomerOrderDetailResponse> {
    return this.http.get<CustomerOrderDetailResponse>(`${this.apiUrl}/orders/${id}`, { withCredentials: true });
  }
}
