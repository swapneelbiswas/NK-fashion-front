import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, map, Observable, of, switchMap, throwError } from 'rxjs';
import {
  CreateOrderRequest,
  OrderResponse,
  StoreLocationResponse,
} from '@models/nk-fashion.model';
import { StoreLocationService } from '@services/store-location/store-location.service';

/** An online order before its store is chosen. */
export type OnlineOrderRequest = Omit<CreateOrderRequest, 'storeLocationId' | 'channel'>;

/** The prices in the bag are out of date. */
export class PriceChangedError extends Error {}

/**
 * Orders of the shop and the register (/api/orders).
 */
@Injectable({ providedIn: 'root' })
export class StoreOrderService {
  private readonly apiUrl: string = '/api/orders';

  constructor(
    private readonly http: HttpClient,
    private readonly locations: StoreLocationService,
  ) {}

  /**
   * Creates a draft. It doesn't reserve any stock.
   *
   * @param request The order.
   * @returns Observable emitting the draft.
   */
  public create(request: CreateOrderRequest): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(this.apiUrl, request, { withCredentials: true });
  }

  /**
   * Gets an order with its lines.
   *
   * @param id Order identifier.
   * @returns Observable emitting the order.
   */
  public getOrderById(id: number): Observable<OrderResponse> {
    return this.http.get<OrderResponse>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }

  /**
   * Confirms a draft and reserves its stock.
   *
   * @param id Order identifier.
   * @returns Observable emitting the order, or a 409 error if stock ran out.
   */
  public confirm(id: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/${id}/confirm`, {}, { withCredentials: true });
  }

  /**
   * Completes a confirmed order and takes its stock.
   *
   * @param id Order identifier.
   * @returns Observable emitting the order.
   */
  public complete(id: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/${id}/complete`, {}, { withCredentials: true });
  }

  /**
   * Cancels an order and releases its stock.
   *
   * @param id Order identifier.
   * @returns Observable emitting the order.
   */
  public cancel(id: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/${id}/cancel`, {}, { withCredentials: true });
  }

  /**
   * Sells items over the counter: creates, confirms and completes the order.
   *
   * @param sale The register's store, what is sold and to whom. The notes hold
   * the payment details, which the API has no fields for.
   * @param expectedTotal Total the customer paid.
   * @returns Observable emitting the completed order. If it fails, nothing is sold.
   */
  public sellAtRegister(
    sale: Omit<CreateOrderRequest, 'channel'>,
    expectedTotal: number,
  ): Observable<OrderResponse> {
    return this.create({ ...sale, channel: 'POS' }).pipe(
      switchMap((draft: OrderResponse): Observable<OrderResponse> =>
        this.orCancel(
          draft.id,
          draft.grandTotal === expectedTotal
            ? this.confirm(draft.id).pipe(switchMap(() => this.complete(draft.id)))
            : throwError(() => new PriceChangedError()),
        ),
      ),
    );
  }

  /**
   * Places an online order at the first store that has everything in stock.
   * Warehouses come first. The API doesn't tell shoppers what is in stock, so
   * the stores are tried one after another.
   *
   * @param request The order.
   * @param expectedTotal Total the shopper agreed to.
   * @returns Observable emitting the confirmed order.
   */
  public placeOnline(request: OnlineOrderRequest, expectedTotal: number): Observable<OrderResponse> {
    return this.locations.getLocations(true).pipe(
      switchMap((stores: StoreLocationResponse[]): Observable<OrderResponse> => {
        const isWarehouse: (store: StoreLocationResponse) => boolean = (store) =>
          store.locationType.toLowerCase() === 'warehouse';
        const ids: number[] = [
          ...stores.filter(isWarehouse),
          ...stores.filter((store: StoreLocationResponse): boolean => !isWarehouse(store)),
        ].map((store: StoreLocationResponse): number => store.id);
        return ids.length > 0
          ? this.tryStores(ids, request, expectedTotal)
          : throwError(() => new Error('There is no active store location'));
      }),
    );
  }

  /**
   * Tries the first store, and the next one if it is out of stock.
   *
   * @param stores Store identifiers, best first.
   * @param request The order.
   * @param expectedTotal Total the shopper agreed to.
   * @returns Observable emitting the confirmed order.
   */
  private tryStores(
    stores: number[],
    request: OnlineOrderRequest,
    expectedTotal: number,
  ): Observable<OrderResponse> {
    const [storeLocationId, ...others]: number[] = stores;
    return this.create({ ...request, storeLocationId, channel: 'Online' }).pipe(
      switchMap((draft: OrderResponse): Observable<OrderResponse> =>
        this.orCancel(
          draft.id,
          draft.grandTotal === expectedTotal
            ? this.confirm(draft.id)
            : throwError(() => new PriceChangedError()),
        ),
      ),
      catchError((err: unknown): Observable<OrderResponse> => {
        const isOutOfStock: boolean = err instanceof HttpErrorResponse && err.status === 409;
        return isOutOfStock && others.length > 0
          ? this.tryStores(others, request, expectedTotal)
          : throwError(() => err);
      }),
    );
  }

  /**
   * Cancels an order if its next step fails, so it doesn't keep stock reserved.
   *
   * @param id Order identifier.
   * @param step The next step.
   * @returns Observable emitting the result of the step, or its error.
   */
  private orCancel(id: number, step: Observable<OrderResponse>): Observable<OrderResponse> {
    return step.pipe(
      catchError((err: unknown): Observable<OrderResponse> =>
        this.cancel(id).pipe(
          map((): null => null),
          catchError((cancelError: unknown): Observable<null> => {
            console.error(`[StoreOrderService] Could not cancel order ${id}:`, cancelError);
            return of(null);
          }),
          switchMap((): Observable<never> => throwError(() => err)),
        ),
      ),
    );
  }
}
