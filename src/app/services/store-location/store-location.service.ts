import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateStoreLocationRequest,
  StoreLocationResponse,
  UpdateStoreLocationRequest,
} from '@models/nk-fashion.model';
import { toParams } from '@utils/http-params';

/** Shops and warehouses. */
@Injectable({ providedIn: 'root' })
export class StoreLocationService {
  private readonly apiUrl: string = '/api/store-locations';

  constructor(private readonly http: HttpClient) {}

  /**
   * Lists the locations.
   *
   * @param isActive Whether it is active.
   * @returns Observable emitting the locations.
   */
  public getLocations(isActive?: boolean): Observable<StoreLocationResponse[]> {
    return this.http.get<StoreLocationResponse[]>(`${this.apiUrl}`, {
      withCredentials: true,
      params: toParams({ isActive }),
    });
  }

  /**
   * Creates a location.
   *
   * @param payload The data to send.
   * @returns Observable emitting the new location.
   */
  public createLocation(payload: CreateStoreLocationRequest): Observable<StoreLocationResponse> {
    return this.http.post<StoreLocationResponse>(`${this.apiUrl}`, payload, { withCredentials: true });
  }

  /**
   * Updates a location.
   *
   * @param id Record identifier.
   * @param payload The data to send.
   * @returns Observable emitting the changed location.
   */
  public updateLocation(
    id: number,
    payload: UpdateStoreLocationRequest,
  ): Observable<StoreLocationResponse> {
    return this.http.put<StoreLocationResponse>(`${this.apiUrl}/${id}`, payload, { withCredentials: true });
  }

  /**
   * Deactivates a location.
   *
   * @param id Record identifier.
   * @returns Observable emitting nothing useful.
   */
  public deactivateLocation(id: number): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }
}
