export type JwtPayload = Record<string, unknown>;

/**
 * Names each claim can appear under. ASP.NET writes either the short JWT name
 * or the long URI, depending on how the token is created.
 */
const CLAIM_NAMES: Record<'role' | 'name' | 'email' | 'nameidentifier', string[]> = {
  role: ['role', 'roles', 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'],
  name: ['name', 'unique_name', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'],
  email: ['email', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'],
  nameidentifier: [
    'sub',
    'nameid',
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier',
  ],
};

/**
 * Reads a JWT's payload. The signature is not checked: the backend does that,
 * and the result is only used to decide what the UI shows.
 *
 * @param token The encoded JWT.
 * @returns The payload, or `null` if the token isn't a readable JWT.
 */
export function decodeJwt(token: string): JwtPayload | null {
  try {
    const base64: string = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes: Uint8Array = Uint8Array.from(atob(base64), (c: string): number => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * Reads every value of a claim. Employees can have several roles.
 *
 * @param payload The decoded JWT payload.
 * @param claim The claim to read.
 * @returns The values, or an empty list.
 */
export function getClaimValues(
  payload: JwtPayload | null,
  claim: keyof typeof CLAIM_NAMES,
): string[] {
  for (const name of CLAIM_NAMES[claim]) {
    const raw: unknown = payload?.[name];
    if (raw !== undefined && raw !== null) return [raw].flat().map(String);
  }
  return [];
}

/**
 * Reads a claim under any of its known names.
 *
 * @param payload The decoded JWT payload.
 * @param claim The claim to read.
 * @returns The claim as text (the first one if there are several), or `null`.
 */
export function getClaim(
  payload: JwtPayload | null,
  claim: keyof typeof CLAIM_NAMES,
): string | null {
  for (const name of CLAIM_NAMES[claim]) {
    const raw: unknown = payload?.[name];
    const value: unknown = Array.isArray(raw) ? raw[0] : raw;
    if (value !== undefined && value !== null) return String(value);
  }
  return null;
}
