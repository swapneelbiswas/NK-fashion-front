import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, Observable, of, tap } from 'rxjs';
import { environment } from '@env/environment';
import { PosRecords, PosSeed } from '@models/pos.model';

/** Where the records are kept in the browser. The older `nk_pos_records` holds rupee amounts. */
export const POS_STORAGE_KEY: string = 'nk_pos_records_aud';

/**
 * Used if pos.json can't be loaded.
 *
 * @returns A file without any records or products.
 */
function emptySeed(): PosSeed {
  return {
    records: {
      shiftOpeningFloat: 0,
      sales: [],
      returns: [],
      floatEntries: [],
      parkedOrders: [],
      soldDemoPieces: [],
    },
    products: [],
    jewellery: [],
  };
}

/**
 * Keeps POS sales, refunds and cash movements until the backend has an API for
 * them. They start from /assets/data/pos.json and are saved in this browser
 * only, so other devices don't see them.
 */
@Injectable({ providedIn: 'root' })
export class PosDataService {
  /** Serialized records, used until something is saved or if saving fails. */
  private latest: string = JSON.stringify(emptySeed().records);

  /** Real sales are kept apart from the examples. */
  private readonly storageKey: string = environment.mock_data ? POS_STORAGE_KEY : `${POS_STORAGE_KEY}_live`;

  constructor(private readonly http: HttpClient) {}

  /**
   * Loads pos.json. Call this before reading or changing records.
   *
   * @returns Observable emitting the file, or an empty one if it can't be loaded.
   */
  public load(): Observable<PosSeed> {
    if (!environment.mock_data) return of(emptySeed());
    return this.http.get<PosSeed>('/assets/data/pos.json').pipe(
      catchError((err: unknown): Observable<PosSeed> => {
        console.error('[PosDataService] Could not load pos.json:', err);
        return of(emptySeed());
      }),
      tap((seed: PosSeed): void => {
        this.latest = JSON.stringify(seed.records);
      }),
    );
  }

  /**
   * Reads the records, including changes made in other windows.
   *
   * @returns A copy of the records.
   */
  public current(): PosRecords {
    try {
      const saved: string | null = localStorage.getItem(this.storageKey);
      if (saved) return JSON.parse(saved);
    } catch (err: unknown) {
      console.error('[PosDataService] Could not read the saved records:', err);
    }
    return JSON.parse(this.latest);
  }

  /**
   * Changes the latest records and saves them.
   *
   * @param edit Function that edits the records it is given.
   * @returns The changed records.
   */
  public change(edit: (records: PosRecords) => void): PosRecords {
    const records: PosRecords = this.current();
    edit(records);
    this.latest = JSON.stringify(records);
    try {
      localStorage.setItem(this.storageKey, this.latest);
    } catch (err: unknown) {
      // Storage is full or blocked. Drop the outdated copy and keep going in memory.
      console.error('[PosDataService] Could not save the records:', err);
      localStorage.removeItem(this.storageKey);
    }
    return records;
  }
}
