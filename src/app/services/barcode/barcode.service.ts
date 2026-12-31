import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BarcodeLookupResponse } from '@models/nk-fashion.model';

/** Barcode lookup and labels. */
@Injectable({ providedIn: 'root' })
export class BarcodeService {
  private readonly apiUrl: string = '/api/barcodes';

  constructor(private readonly http: HttpClient) {}

  /**
   * Finds the variant or jewellery piece with a barcode.
   *
   * @param barcode The barcode.
   * @returns Observable emitting what the barcode belongs to.
   */
  public lookup(barcode: string): Observable<BarcodeLookupResponse> {
    return this.http.get<BarcodeLookupResponse>(`${this.apiUrl}/${encodeURIComponent(barcode)}`, { withCredentials: true });
  }

  /**
   * Creates one label.
   *
   * @param barcode The barcode.
   * @returns Observable emitting the label as a PDF.
   */
  public getLabel(barcode: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${encodeURIComponent(barcode)}/label`, {
      withCredentials: true,
      responseType: 'blob',
    });
  }

  /**
   * Creates several labels.
   *
   * @param barcodes The barcodes.
   * @returns Observable emitting the labels as a PDF.
   */
  public getLabels(barcodes: string[]): Observable<Blob> {
    return this.http.post(
      `${this.apiUrl}/labels`,
      { barcodes },
      { withCredentials: true, responseType: 'blob' },
    );
  }
}
