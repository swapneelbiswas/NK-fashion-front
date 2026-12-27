import { Injectable } from '@angular/core';
import { AuthTokenResponse } from '@models/nk-fashion.model';

/**
 * Holds the access and refresh tokens.
 *
 * The access token is kept in memory only, so it is never written to disk.
 * The refresh token has to survive a page reload and be shared between tabs,
 * so it lives in localStorage. Scripts on the page can read localStorage;
 * moving the refresh token to an HttpOnly cookie would need backend support.
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  private readonly REFRESH_KEY: string = 'nk_refresh_token';
  private currentAccessToken: string | null = null;

  /**
   * @returns The access token, or `null` if this tab has none.
   */
  get accessToken(): string | null {
    return this.currentAccessToken;
  }

  /**
   * @returns The refresh token, or `null` when signed out.
   */
  get refreshToken(): string | null {
    return localStorage.getItem(this.REFRESH_KEY);
  }

  /**
   * Replaces both tokens.
   *
   * @param tokens The token pair returned by the API.
   */
  save(tokens: AuthTokenResponse): void {
    if (!tokens?.accessToken || !tokens.refreshToken) {
      throw new Error('Auth response must contain accessToken and refreshToken');
    }
    this.currentAccessToken = tokens.accessToken;
    localStorage.setItem(this.REFRESH_KEY, tokens.refreshToken);
  }

  /**
   * Discards both tokens.
   */
  clear(): void {
    this.currentAccessToken = null;
    localStorage.removeItem(this.REFRESH_KEY);
  }
}
