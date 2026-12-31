import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateCustomerRequest,
  CustomerQuery,
  CustomerResponse,
  UpdateCustomerRequest,
} from '@models/nk-fashion.model';
import { toParams } from '@utils/http-params';

/** Customer records. */
@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly apiUrl: string = '/api/customers';

  constructor(private readonly http: HttpClient) {}

  /**
   * Searches the customers.
   *
   * @param query Optional filters.
   * @returns Observable emitting one page of customers.
   */
  public getCustomers(query?: CustomerQuery): Observable<CustomerResponse[]> {
    return this.http.get<CustomerResponse[]>(`${this.apiUrl}`, {
      withCredentials: true,
      params: toParams(query),
    });
  }

  /**
   * Gets a customer.
   *
   * @param id Record identifier.
   * @returns Observable emitting the customer.
   */
  public getCustomerById(id: number): Observable<CustomerResponse> {
    return this.http.get<CustomerResponse>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }

  /**
   * Creates a customer.
   *
   * @param payload The data to send.
   * @returns Observable emitting the new customer.
   */
  public createCustomer(payload: CreateCustomerRequest): Observable<CustomerResponse> {
    return this.http.post<CustomerResponse>(`${this.apiUrl}`, payload, { withCredentials: true });
  }

  /**
   * Updates a customer.
   *
   * @param id Record identifier.
   * @param payload The data to send.
   * @returns Observable emitting the changed customer.
   */
  public updateCustomer(id: number, payload: UpdateCustomerRequest): Observable<CustomerResponse> {
    return this.http.put<CustomerResponse>(`${this.apiUrl}/${id}`, payload, { withCredentials: true });
  }

  /**
   * Deactivates a customer.
   *
   * @param id Record identifier.
   * @returns Observable emitting nothing useful.
   */
  public deactivateCustomer(id: number): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }
}
