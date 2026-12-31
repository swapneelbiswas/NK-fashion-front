import { HttpErrorResponse } from '@angular/common/http';

/**
 * Joins a list of errors.
 *
 * @param errors Texts, or ASP.NET Identity errors with a `description`.
 * @returns The texts in one line.
 */
function describe(errors: unknown[]): string {
  return errors
    .map((error: unknown): unknown => (error as { description?: string } | null)?.description ?? error)
    .filter((text: unknown): boolean => typeof text === 'string')
    .join(' ');
}

/**
 * Gets a message to show from an API error. The API answers with a `message`,
 * a list of `errors`, or `errors` grouped by field.
 *
 * @param err The error.
 * @param fallback Shown when the API gave no reason.
 * @returns The message.
 */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof HttpErrorResponse)) return fallback;
  if (err.status === 403) return "Your account doesn't have access to this.";

  const body: { message?: unknown; errors?: unknown } | null = err.error;
  if (typeof body?.message === 'string' && body.message.trim()) return body.message;
  if (body?.errors && typeof body.errors === 'object') {
    return describe(Object.values(body.errors).flat()) || fallback;
  }
  if (Array.isArray(body)) return describe(body) || fallback;
  return fallback;
}
