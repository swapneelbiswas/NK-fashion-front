import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdjustStockRequest,
  InventoryBalanceResponse,
  InventoryQuery,
  ReceiveStockRequest,
  StockMovementResponse,
  TransferStockRequest,
} from '@models/nk-fashion.model';
import { toParams } from '@utils/http-params';

/** Stock of product variants. Needs an employee login. */
@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly apiUrl: string = '/api/inventory';

  constructor(private readonly http: HttpClient) {}

  /**
   * Lists stock levels by variant and location.
   *
   * @param query Optional filters.
   * @returns Observable emitting the stock levels.
   */
  public getBalances(query?: InventoryQuery): Observable<InventoryBalanceResponse[]> {
    return this.http.get<InventoryBalanceResponse[]>(`${this.apiUrl}`, {
      withCredentials: true,
      params: toParams(query),
    });
  }

  /**
   * Lists stock movements.
   *
   * @param query Optional filters.
   * @returns Observable emitting the movements, newest first.
   */
  public getHistory(query?: InventoryQuery): Observable<StockMovementResponse[]> {
    return this.http.get<StockMovementResponse[]>(`${this.apiUrl}/history`, {
      withCredentials: true,
      params: toParams(query),
    });
  }

  /**
   * Adds received stock.
   *
   * @param payload The data to send.
   * @returns Observable emitting the new stock level.
   */
  public receive(payload: ReceiveStockRequest): Observable<unknown> {
    return this.http.post<unknown>(`${this.apiUrl}/receive`, payload, { withCredentials: true });
  }

  /**
   * Corrects stock after a count or damage.
   *
   * @param payload The data to send.
   * @returns Observable emitting the new stock level.
   */
  public adjust(payload: AdjustStockRequest): Observable<unknown> {
    return this.http.post<unknown>(`${this.apiUrl}/adjust`, payload, { withCredentials: true });
  }

  /**
   * Moves stock to another location at once.
   *
   * @param payload The data to send.
   * @returns Observable emitting the API's confirmation.
   */
  public transfer(payload: TransferStockRequest): Observable<unknown> {
    return this.http.post<unknown>(`${this.apiUrl}/transfer`, payload, { withCredentials: true });
  }

  /**
   * Adds received stock and creates its barcode labels.
   *
   * @param payload The data to send.
   * @returns Observable emitting the labels as a PDF.
   */
  public receiveWithLabels(payload: ReceiveStockRequest): Observable<Blob> {
    return this.http.post(`${this.apiUrl}/receive-with-labels`, payload, {
      withCredentials: true,
      responseType: 'blob',
    });
  }
}
