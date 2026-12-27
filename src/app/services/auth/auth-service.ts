import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  catchError,
  defer,
  finalize,
  firstValueFrom,
  from,
  map,
  Observable,
  of,
  shareReplay,
  timeout,
} from 'rxjs';
import { environment } from '@env/environment';
import { RoleAclConfig } from '@models/acl.model';
import { AuthLoginRequest } from '@models/auth.model';
import { AuthTokenResponse, LoginRequest, RefreshTokenRequest } from '@models/nk-fashion.model';

import { AclService } from '@services/acl/acl.service';
import { AuthState, ROLE_MAP, UserType } from '@services/auth/auth-role';
import { AuthStateService } from '@services/auth/auth-state';
import { TokenStorageService } from '@services/auth/token-storage.service';
import { BranchService } from '@services/branch/branch-service';
import { GlobalUiService } from '@utils/global/global-service';
import { decodeJwt, getClaim, JwtPayload } from '@utils/jwt.util';

/** Give up on a refresh call after this long, so it can't block the app. */
const REFRESH_TIMEOUT_MS: number = 15000;

/** Names the browser lock that stops two tabs refreshing at once. */
const REFRESH_LOCK: string = 'nk_auth_refresh';

/**
 * Authentication service for login, token refresh and logout.
 *
 * While `environment.mock_auth` is `true`, login is simulated in the browser.
 * Otherwise it uses the token pair issued by /api/Auth.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly STORAGE_KEY = 'nk_auth_state';
  private readonly apiUrl: string = '/api/Auth';

  /** The refresh in progress, shared by every request waiting on it. */
  private refreshInFlight$: Observable<string> | null = null;

  constructor(
    private http: HttpClient,
    private ui: GlobalUiService,
    private authState: AuthStateService,
    private branchService: BranchService,
    private aclService: AclService,
    private tokens: TokenStorageService,
  ) {}

  /**
   * Signs the user in and stores the returned tokens.
   *
   * @param data Login request payload containing user credentials.
   * @returns Observable emitting the signed-in user's auth state.
   */
  loginApi(data: AuthLoginRequest): Observable<AuthState> {
    if (environment.mock_auth) return this.mockLogin(data);

    const payload: LoginRequest = {
      email: data.user_id ?? data.branch_code ?? String(),
      password: data.password,
    };
    return this.http.post<AuthTokenResponse>(`${this.apiUrl}/login`, payload).pipe(
      map((res: AuthTokenResponse): AuthState => {
        // Read the role first: an unusable token must not be stored.
        const state: AuthState = this.stateFromToken(res.accessToken);
        this.tokens.save(res);
        return state;
      }),
    );
  }

  /**
   * Exchanges the refresh token for a new token pair and stores both.
   * Calls made while a refresh is running share its result.
   *
   * @returns Observable emitting the new access token.
   */
  refresh(): Observable<string> {
    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = defer(() => from(this.withRefreshLock())).pipe(
        finalize((): void => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1),
      );
    }
    return this.refreshInFlight$;
  }

  /**
   * Runs the refresh while holding a lock shared by all tabs. Tabs share one
   * refresh token, so using it twice at once would invalidate the session.
   *
   * @returns Promise resolving to the new access token.
   */
  private async withRefreshLock(): Promise<string> {
    // Web Locks only exist on HTTPS and localhost.
    if (!navigator.locks) return this.requestNewTokens();
    return await navigator.locks.request(REFRESH_LOCK, () => this.requestNewTokens());
  }

  /**
   * Calls POST /api/Auth/refresh and replaces both stored tokens.
   *
   * @returns Promise resolving to the new access token.
   */
  private requestNewTokens(): Promise<string> {
    // Read inside the lock: another tab may have just replaced it.
    const refreshToken: string | null = this.tokens.refreshToken;
    if (!refreshToken) return Promise.reject(new Error('No refresh token'));

    const payload: RefreshTokenRequest = { refreshToken };
    return firstValueFrom(
      this.http.post<AuthTokenResponse>(`${this.apiUrl}/refresh`, payload).pipe(
        timeout(REFRESH_TIMEOUT_MS),
        map((res: AuthTokenResponse): string => {
          // Logged out while waiting: don't bring the session back.
          if (this.tokens.refreshToken !== refreshToken) {
            throw new Error('Session changed during refresh');
          }
          this.tokens.save(res);
          return res.accessToken;
        }),
      ),
    );
  }

  /**
   * Builds the auth state from the claims in an access token. The role comes
   * only from the token, never from the login page the user happened to use.
   *
   * @param accessToken The JWT issued by the backend.
   * @returns The user's auth state.
   */
  private stateFromToken(accessToken: string): AuthState {
    const claims: JwtPayload | null = decodeJwt(accessToken);
    const rawRole: string | null = getClaim(claims, 'role');
    const role: string | null = rawRole
      ? this.aclService.resolveCanonicalRole(ROLE_MAP[rawRole] ?? rawRole)
      : null;
    const roleAcl: RoleAclConfig | null = role ? this.aclService.getRoleConfigSync(role) : null;
    if (!role || !roleAcl) {
      throw new Error(`Access token has no known role (got "${rawRole}")`);
    }

    const loginId: string | null = getClaim(claims, 'email') ?? getClaim(claims, 'nameidentifier');
    return {
      role: role as UserType,
      user_name: getClaim(claims, 'name') ?? loginId ?? roleAcl.name,
      login_id: loginId ?? undefined,
      allowedPages: roleAcl.allowedPages,
      allowedActions: ['create', 'read', 'update', 'delete'],
      permissions: roleAcl.permissions as Record<string, boolean>,
    };
  }

  /**
   * Statically simulates sending login credentials to the authentication API.
   *
   * @param data Login request payload containing user credentials.
   * @returns Observable emitting the simulated login response auth state.
   */
  private mockLogin(data: AuthLoginRequest): Observable<AuthState> {
    const roleId: string = data.role; // e.g. '0', '1', '2', '3'
    const role: UserType = (ROLE_MAP[roleId] || (data.role as UserType) || 'customer') as UserType;
    const canonicalRole: string = this.aclService.resolveCanonicalRole(role);
    const roleAcl: RoleAclConfig | null = this.aclService.getRoleConfigSync(canonicalRole);


    const userName: string = roleAcl?.name || 'NK Fashions User';
    const loginId: string = data.user_id || data.branch_code || `${canonicalRole}_user`;
    const allowedPages: string[] = roleAcl?.allowedPages || [];
    const permissions: Record<string, boolean> = (roleAcl?.permissions as Record<string, boolean>) || {};

    const state: AuthState = {
      role: canonicalRole as UserType,
      user_name: userName,
      login_id: loginId,
      allowedPages,
      allowedActions: ['create', 'read', 'update', 'delete'],
      permissions,
      hospital_code: data.hospital_code,
      branch_code: data.branch_code,
      branch_name: data.branch_code ? `Store ${data.branch_code}` : 'Sydney Flagship Store',
    };

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(state));
    return of(state);
  }

  /**
   * Restores the session on startup, or after another tab logs in or out.
   * The access token only lives in memory, so this obtains a fresh one.
   *
   * @returns An Observable that emits the current user's `AuthState` if logged in, or `null`.
   */
  me(): Observable<AuthState | null> {
    if (!environment.mock_auth) {
      if (!this.tokens.refreshToken) {
        this.tokens.clear();
        return of(null);
      }
      return this.refresh().pipe(
        map((accessToken: string): AuthState => this.stateFromToken(accessToken)),
        catchError((err: unknown): Observable<null> => {
          console.warn('[AuthService] Could not restore the session:', err);
          this.clearSession();
          return of(null);
        }),
      );
    }

    const raw: string | null = localStorage.getItem(this.STORAGE_KEY);
    if (!raw) {
      return of(null);
    }
    try {
      const state: AuthState = JSON.parse(raw);
      // Use the current permissions, not the ones saved at login.
      const roleAcl: RoleAclConfig | null = this.aclService.getRoleConfigSync(state.role);
      return of(
        roleAcl
          ? {
              ...state,
              allowedPages: roleAcl.allowedPages,
              permissions: roleAcl.permissions as Record<string, boolean>,
            }
          : state,
      );
    } catch {
      return of(null);
    }
  }

  /**
   * Logs out by discarding the stored session.
   *
   * @returns Observable that completes when logout succeeds
   */
  logout(): Observable<void> {
    this.clearSession();
    return of(undefined);
  }

  /**
   * Discards the tokens and any simulated session.
   */
  clearSession(): void {
    this.tokens.clear();
    localStorage.removeItem(this.STORAGE_KEY);
  }
}

