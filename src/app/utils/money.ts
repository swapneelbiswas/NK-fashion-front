import { Pipe, PipeTransform } from '@angular/core';

/** Currency of all prices, unless an API item names another one. */
export const STORE_CURRENCY: string = 'AUD';

/** Australian GST in percent. Prices include it. */
export const GST_PERCENT: number = 10;

/** Dollars that one loyalty point is worth. */
export const LOYALTY_POINT_VALUE: number = 0.02;

const DOLLARS: Intl.NumberFormat = new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: STORE_CURRENCY,
});
const TWO_DECIMALS: Intl.NumberFormat = new Intl.NumberFormat('en-AU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Rounds an amount to whole cents.
 *
 * @param amount The amount.
 * @returns The rounded amount.
 */
export function toMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * GST contained in a price that includes it.
 *
 * @param total Price including GST.
 * @returns The GST, in whole cents.
 */
export function includedGst(total: number): number {
  return toMoney((total * GST_PERCENT) / (100 + GST_PERCENT));
}

/**
 * Formats an amount, such as $1,189.00. Other currencies show their code.
 *
 * @param amount The amount. Nothing counts as 0.
 * @param currency Currency code. Defaults to Australian dollars.
 * @returns The formatted amount.
 */
export function formatMoney(
  amount: number | null | undefined,
  currency: string | null | undefined = STORE_CURRENCY,
): string {
  const value: number = amount ?? 0;
  return !currency || currency === STORE_CURRENCY
    ? DOLLARS.format(value)
    : `${currency} ${TWO_DECIMALS.format(value)}`;
}

/** Formats an amount in a template: `{{ price | money }}`. */
@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
  /**
   * Formats an amount.
   *
   * @param amount The amount.
   * @param currency Currency code. Defaults to Australian dollars.
   * @returns The formatted amount.
   */
  public transform(amount: number | null | undefined, currency?: string | null): string {
    return formatMoney(amount, currency);
  }
}
