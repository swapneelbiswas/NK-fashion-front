import { Location } from '@angular/common';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { catchError, Observable, switchMap, throwError } from 'rxjs';
import { environment } from '@env/environment';
import { AclService } from '@services/acl/acl.service';
import { UserType } from '@services/auth/auth-role';
import { AuthService } from '@services/auth/auth-service';
import { AuthStateService } from '@services/auth/auth-state';
import { TokenStorageService } from '@services/auth/token-storage.service';
import {
  GlobalUiService,
  SESSION_EXPIRED_CODE,
} from '@utils/global/global-service';
import { decodeJwt } from '@utils/jwt.util';
import { CommonLabels } from '@utils/ln/jp-localization';

/** Endpoints that work without a session. A 401 from them means bad credentials. */
const TOKEN_ENDPOINTS: RegExp =
  /^\/api\/(auth\/(login|refresh|logout|register|email\/[\w-]+)|admin\/users\/accept-invitation)$/i;

/**
 * Checks that a request goes to our own API, so tokens are never sent elsewhere.
 *
 * @param url The request URL.
 * @returns `true` for relative /api/ URLs and URLs under `environment.api_url`.
 */
function isOwnApi(url: string): boolean {
  return url.startsWith('/api/') || url.startsWith(`${environment.api_url}/`);
}

/**
 * Adds the access token to a request.
 *
 * @param req The original request.
 * @param token The access token, or `null` to leave the request unchanged.
 * @returns The request to send.
 */
function withToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

/**
 * Decides whether a 401 was caused by the access token expiring.
 *
 * @param error The 401 response.
 * @param sentToken The access token the request was sent with.
 * @returns `false` only when the backend gave a different reason.
 */
function isTokenExpired(error: HttpErrorResponse, sentToken: string | null): boolean {
  // This tab has no access token yet; the refresh token can get one.
  if (!sentToken) return true;

  // ASP.NET: Bearer error="invalid_token", error_description="The token expired at ..."
  const reason: string | null = error.headers.get('WWW-Authenticate');
  if (reason && /expired/i.test(reason)) return true;

  const exp: unknown = decodeJwt(sentToken)?.['exp'];
  if (typeof exp !== 'number' || exp * 1000 <= Date.now()) return true;

  // Not expired by this device's clock, which may be wrong. Trust the backend
  // if it named another error; otherwise one refresh attempt is harmless.
  return !reason?.includes('error=');
}

/**
 * Sends the access token with every API request and handles 401 responses.
 *
 * When the token has expired, it is refreshed and the request is retried once.
 * If that isn't possible, the session is cleared and the user is sent to their
 * login page. Requests that fail together share a single refresh.
 *
 * @param req - The HTTP request
 * @param next - The next HTTP handler
 * @returns Observable of HTTP events
 */
export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
): Observable<HttpEvent<unknown>> => {
  if (!isOwnApi(req.url) || TOKEN_ENDPOINTS.test(req.url)) return next(req);

  const injector: Injector = inject(Injector);
  const tokens: TokenStorageService = inject(TokenStorageService);
  const sentToken: string | null = tokens.accessToken;

  /**
   * Ends the session and passes the original error on to the caller.
   *
   * @param error The 401 response.
   * @returns Observable that emits the error.
   */
  const endSession: (error: HttpErrorResponse) => Observable<never> = (error) => {
    expireSession(injector);
    return throwError(() => error);
  };

  return next(withToken(req, sentToken)).pipe(
    catchError((error: HttpErrorResponse): Observable<HttpEvent<unknown>> => {
      if (error.status !== 401) return throwError(() => error);
      // Demo accounts have no token, so the API refuses them. They stay signed in.
      if (environment.mock_auth && !sentToken && !tokens.refreshToken) return throwError(() => error);
      if (!tokens.refreshToken || !isTokenExpired(error, sentToken)) return endSession(error);

      const retry: (token: string) => Observable<HttpEvent<unknown>> = (token) =>
        next(withToken(req, token)).pipe(
          catchError((retryError: HttpErrorResponse) =>
            retryError.status === 401 ? endSession(retryError) : throwError(() => retryError),
          ),
        );

      // Another request already refreshed while this one was in flight.
      if (tokens.accessToken && tokens.accessToken !== sentToken) return retry(tokens.accessToken);

      // The inner catchError covers only the refresh, so an error from the
      // retried request (a 400 or 500, say) doesn't end the session.
      return injector.get(AuthService).refresh().pipe(
        catchError(() => endSession(error)),
        switchMap(retry),
      );
    }),
  );
};

/**
 * Clears the session and, unless the user is on a public page, sends them to
 * the login page for their role with a "session expired" message.
 *
 * @param injector Injector used to look up the services involved.
 */
function expireSession(injector: Injector): void {
  const authState: AuthStateService = injector.get(AuthStateService);
  const role: UserType | null = authState.role;
  const path: string = injector.get(Location).path();

  injector.get(AuthService).clearSession();
  // Several requests can fail together; only the first has a session to end.
  if (!role) return;
  authState.clear();

  const isPublicPage: boolean =
    !path || path === '/' || /^\/(landing|login|product|register|accept-invitation)\b/.test(path);
  if (isPublicPage) return;

  const loginPage: string = `/${injector.get(AclService).resolveCanonicalRole(role)}`;
  injector
    .get(GlobalUiService)
    .showCard(CommonLabels.SESSION_EXPIRED_MESSAGE, SESSION_EXPIRED_CODE, loginPage);
}
