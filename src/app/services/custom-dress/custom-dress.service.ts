import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateCustomDressOrderRequest,
  CustomDressImageResponse,
  CustomDressOrderResponse,
  CustomDressOrderStatus,
  CustomDressQuotationRequest,
} from '@models/nk-fashion.model';
import { toParams } from '@utils/http-params';

/** Made-to-measure orders, for the signed-in customer and for administrators. */
@Injectable({ providedIn: 'root' })
export class CustomDressService {
  private readonly apiUrl: string = '/api/custom-dress-orders';
  private readonly adminUrl: string = '/api/admin/custom-dress-orders';

  constructor(private readonly http: HttpClient) {}

  /**
   * Requests a custom dress.
   *
   * @param payload The request.
   * @returns Observable emitting the new order.
   */
  public createOrder(payload: CreateCustomDressOrderRequest): Observable<CustomDressOrderResponse> {
    return this.http.post<CustomDressOrderResponse>(this.apiUrl, payload, { withCredentials: true });
  }

  /**
   * Lists the customer's custom dresses.
   *
   * @returns Observable emitting the orders.
   */
  public getOrders(): Observable<CustomDressOrderResponse[]> {
    return this.http.get<CustomDressOrderResponse[]>(this.apiUrl, { withCredentials: true });
  }

  /**
   * Gets one of the customer's custom dresses.
   *
   * @param id Order identifier.
   * @returns Observable emitting the order.
   */
  public getOrderById(id: number): Observable<CustomDressOrderResponse> {
    return this.http.get<CustomDressOrderResponse>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }

  /**
   * Adds reference pictures.
   *
   * @param id Order identifier.
   * @param files The pictures.
   * @returns Observable completing when they are saved.
   */
  public uploadImages(id: number, files: File[]): Observable<unknown> {
    const form: FormData = new FormData();
    files.forEach((file: File): void => form.append('files', file));
    return this.http.post<unknown>(`${this.apiUrl}/${id}/images`, form, { withCredentials: true });
  }

  /**
   * Lists the reference pictures.
   *
   * @param id Order identifier.
   * @returns Observable emitting the pictures.
   */
  public getImages(id: number): Observable<CustomDressImageResponse[]> {
    return this.http.get<CustomDressImageResponse[]>(`${this.apiUrl}/${id}/images`, {
      withCredentials: true,
    });
  }

  /**
   * Downloads a reference picture. An `img` can't, because it sends no token.
   *
   * @param id Order identifier.
   * @param imageId Picture identifier.
   * @returns Observable emitting the picture.
   */
  public getImageFile(id: number, imageId: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/images/${imageId}/file`, {
      withCredentials: true,
      responseType: 'blob',
    });
  }

  /**
   * Deletes a reference picture.
   *
   * @param id Order identifier.
   * @param imageId Picture identifier.
   * @returns Observable completing when it is deleted.
   */
  public deleteImage(id: number, imageId: number): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}/images/${imageId}`, {
      withCredentials: true,
    });
  }

  /**
   * Accepts or rejects the quoted price.
   *
   * @param id Order identifier.
   * @param accept `true` to accept.
   * @returns Observable completing when the answer is saved.
   */
  public answerQuotation(id: number, accept: boolean): Observable<unknown> {
    return this.http.post<unknown>(
      `${this.apiUrl}/${id}/quotation/${accept ? 'accept' : 'reject'}`,
      {},
      { withCredentials: true },
    );
  }

  /**
   * Lists the custom dresses of all customers. Administrators only.
   *
   * @param status Only orders with this status.
   * @returns Observable emitting the orders.
   */
  public getAllOrders(status?: CustomDressOrderStatus): Observable<CustomDressOrderResponse[]> {
    return this.http.get<CustomDressOrderResponse[]>(this.adminUrl, {
      withCredentials: true,
      params: toParams({ status }),
    });
  }

  /**
   * Gets any customer's custom dress. Administrators only.
   *
   * @param id Order identifier.
   * @returns Observable emitting the order.
   */
  public getAnyOrderById(id: number): Observable<CustomDressOrderResponse> {
    return this.http.get<CustomDressOrderResponse>(`${this.adminUrl}/${id}`, { withCredentials: true });
  }

  /**
   * Quotes a price. Administrators only.
   *
   * @param id Order identifier.
   * @param payload The price and deposit.
   * @returns Observable completing when it is saved.
   */
  public sendQuotation(id: number, payload: CustomDressQuotationRequest): Observable<unknown> {
    return this.http.post<unknown>(`${this.adminUrl}/${id}/quotation`, payload, {
      withCredentials: true,
    });
  }

  /**
   * Moves an order to its next status. Administrators only.
   *
   * @param id Order identifier.
   * @param status The new status.
   * @param adminNotes Optional notes.
   * @returns Observable completing when it is saved.
   */
  public updateStatus(
    id: number,
    status: CustomDressOrderStatus,
    adminNotes?: string,
  ): Observable<unknown> {
    return this.http.put<unknown>(
      `${this.adminUrl}/${id}/status`,
      { status, adminNotes },
      { withCredentials: true },
    );
  }
}
