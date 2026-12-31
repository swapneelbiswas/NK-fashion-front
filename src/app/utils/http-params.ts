import { HttpParams } from '@angular/common/http';

/**
 * Turns filters into query parameters. Empty filters are left out.
 *
 * @param query The filters.
 * @returns The query parameters.
 */
export function toParams(query?: object): HttpParams {
  return Object.entries(query ?? {}).reduce((params: HttpParams, [name, value]): HttpParams => {
    const text: string = String(value ?? String()).trim();
    return text ? params.set(name, text) : params;
  }, new HttpParams());
}
