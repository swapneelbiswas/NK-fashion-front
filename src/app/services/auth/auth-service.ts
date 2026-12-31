import { HttpClient, HttpErrorResponse } from '@angular/common/http';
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
import { DemoUser } from '@models/demo-user.model';
import {
  AuthResponse,
  AuthTokenResponse,
  LoginRequest,
  RefreshTokenRequest,
  RegisterCustomerRequest,
} from '@models/nk-fashion.model';

import { AclService } from '@services/acl/acl.service';
import { AuthState, ROLE_MAP, UserType } from '@services/auth/auth-role';
import { AuthStateService } from '@services/auth/auth-state';
import { DemoUserService } from '@services/auth/demo-user.service';
import { TokenStorageService } from '@services/auth/token-storage.service';
import { BranchService } from '@services/branch/branch-service';
import { GlobalUiService } from '@utils/global/global-service';
import { decodeJwt, getClaim, getClaimValues, JwtPayload } from '@utils/jwt.util';

/** Give up on a refresh call after this long, so it can't block the app. */
const REFRESH_TIMEOUT_MS: number = 15000;

/** Stop waiting for the server to end the session after this long. */
const LOGOUT_TIMEOUT_MS: number = 3000;

/** Roles from most to least access. A user with several gets the first one. */
const ROLE_ORDER: UserType[] = ['admin', 'manager', 'cashier', 'customer'];

/** Tokens, with the user's details where the API sends them. */
type AuthResult = AuthTokenResponse & Partial<AuthResponse>;

/** Names the browser lock that stops two tabs refreshing at once. */
const REFRESH_LOCK: string = 'nk_auth_refresh';

/**
 * Authentication service for login, token refresh and logout.
 *
 * While `environment.mock_auth` is `true`, login uses the demo accounts in users.json.
 * Otherwise it uses the token pair issued by /api/Auth.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly STORAGE_KEY = 'nk_auth_state';
  private readonly apiUrl: string = '/api/Auth';

  /** The refresh in progress, shared by every request waiting on it. */
  private refreshInFlight$: Observable<AuthResult> | null = null;

  constructor(
    private http: HttpClient,
    private ui: GlobalUiService,
    private authState: AuthStateService,
    private branchService: BranchService,
    private aclService: AclService,
    private tokens: TokenStorageService,
    private demoUsers: DemoUserService,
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
      identifier: (data.user_id ?? data.branch_code ?? String()).trim(),
      password: data.password,
    };
    return this.http
      .post<AuthResult>(`${this.apiUrl}/login`, payload)
      .pipe(map((res: AuthResult): AuthState => this.startSession(res)));
  }

  /**
   * Emails a code that proves the address belongs to the new customer.
   *
   * @param email Email address.
   * @returns Observable completing when the code is sent.
   */
  sendEmailCode(email: string): Observable<unknown> {
    return this.http.post<unknown>(`${this.apiUrl}/email/send-otp`, { email });
  }

  /**
   * Creates a customer account and signs in.
   *
   * @param payload The customer's details with the emailed code.
   * @returns Observable emitting the new customer's auth state.
   */
  register(payload: RegisterCustomerRequest): Observable<AuthState> {
    return this.http
      .post<AuthResult>(`${this.apiUrl}/register`, payload)
      .pipe(map((res: AuthResult): AuthState => this.startSession(res)));
  }

  /**
   * Stores the tokens of a user who just signed in.
   *
   * @param res Response of the login or registration.
   * @returns The user's auth state.
   */
  private startSession(res: AuthResult): AuthState {
    // Read the role first: an unusable token must not be stored.
    const state: AuthState = this.stateFrom(res);
    this.tokens.save(res);
    return state;
  }

  /**
   * Exchanges the refresh token for a new token pair and stores both.
   * Calls made while a refresh is running share its result.
   *
   * @returns Observable emitting the new access token.
   */
  refresh(): Observable<string> {
    return this.refreshSession().pipe(map((res: AuthResult): string => res.accessToken));
  }

  /**
   * Refreshes the tokens, or joins a refresh that is already running.
   *
   * @returns Observable emitting the API's response.
   */
  private refreshSession(): Observable<AuthResult> {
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
   * @returns Promise resolving to the API's response.
   */
  private async withRefreshLock(): Promise<AuthResult> {
    // Web Locks only exist on HTTPS and localhost.
    if (!navigator.locks) return this.requestNewTokens();
    return await navigator.locks.request(REFRESH_LOCK, () => this.requestNewTokens());
  }

  /**
   * Calls POST /api/Auth/refresh and replaces both stored tokens.
   *
   * @returns Promise resolving to the API's response.
   */
  private requestNewTokens(): Promise<AuthResult> {
    // Read inside the lock: another tab may have just replaced it.
    const refreshToken: string | null = this.tokens.refreshToken;
    if (!refreshToken) return Promise.reject(new Error('No refresh token'));

    const payload: RefreshTokenRequest = { refreshToken };
    return firstValueFrom(
      this.http.post<AuthResult>(`${this.apiUrl}/refresh`, payload).pipe(
        timeout(REFRESH_TIMEOUT_MS),
        map((res: AuthResult): AuthResult => {
          // Logged out while waiting: don't bring the session back.
          if (this.tokens.refreshToken !== refreshToken) {
            throw new Error('Session changed during refresh');
          }
          this.tokens.save(res);
          return res;
        }),
      ),
    );
  }

  /**
   * Builds the auth state from the claims in an access token. The role comes
   * only from the token, never from the login page the user happened to use.
   *
   * @param res The API's response with the token.
   * @returns The user's auth state.
   */
  private stateFrom(res: AuthResult): AuthState {
    const claims: JwtPayload | null = decodeJwt(res.accessToken);
    const rawRoles: string[] = getClaimValues(claims, 'role');
    const roles: string[] = rawRoles.map((raw: string): string =>
      this.aclService.resolveCanonicalRole(ROLE_MAP[raw] ?? raw),
    );
    const role: UserType | undefined = ROLE_ORDER.find((known: UserType): boolean =>
      roles.includes(known),
    );
    const roleAcl: RoleAclConfig | null = role ? this.aclService.getRoleConfigSync(role) : null;
    if (!role || !roleAcl) {
      throw new Error(`Access token has no known role (got "${rawRoles.join(', ')}")`);
    }

    const loginId: string | null = getClaim(claims, 'email') ?? getClaim(claims, 'nameidentifier');
    const fullName: string = `${res.firstName ?? String()} ${res.lastName ?? String()}`.trim();
    return {
      role,
      user_name: fullName || (getClaim(claims, 'name') ?? loginId ?? roleAcl.name),
      login_id: loginId ?? undefined,
      customer_id: res.customerId || undefined,
      is_super_admin: rawRoles.includes('SuperAdmin'),
      allowedPages: roleAcl.allowedPages,
      allowedActions: ['create', 'read', 'update', 'delete'],
      permissions: roleAcl.permissions as Record<string, boolean>,
    };
  }

  /**
   * Logs in with a demo account from users.json. As with a real token, the role
   * comes from the account and not from the login page.
   *
   * @param data Login request payload containing user credentials.
   * @returns Observable emitting the auth state, or an error like the API's 401.
   */
  private mockLogin(data: AuthLoginRequest): Observable<AuthState> {
    return this.demoUsers.login(data.user_id ?? String(), data.password).pipe(
      map((user: DemoUser | null): AuthState => {
        const roleAcl: RoleAclConfig | null = user ? this.aclService.getRoleConfigSync(user.role) : null;
        if (!user || !roleAcl) {
          throw new HttpErrorResponse({
            status: 401,
            error: { message: 'Incorrect user ID or password.' },
          });
        }

        const state: AuthState = {
          role: user.role,
          user_name: user.name,
          login_id: user.user_id,
          allowedPages: roleAcl.allowedPages,
          allowedActions: ['create', 'read', 'update', 'delete'],
          permissions: roleAcl.permissions as Record<string, boolean>,
          branch_name: user.branch,
        };
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(state));
        return state;
      }),
    );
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
      return this.refreshSession().pipe(
        map((res: AuthResult): AuthState => this.stateFrom(res)),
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
   * Logs out by discarding the stored session and ending it on the server.
   * If the server can't be reached, the user is still logged out here.
   *
   * @returns Observable that completes when logout succeeds
   */
  logout(): Observable<void> {
    const refreshToken: string | null = this.tokens.refreshToken;
    this.clearSession();
    if (!refreshToken) return of(undefined);

    const payload: RefreshTokenRequest = { refreshToken };
    return this.http.post<unknown>(`${this.apiUrl}/logout`, payload).pipe(
      timeout(LOGOUT_TIMEOUT_MS),
      map((): void => undefined),
      catchError((err: unknown): Observable<void> => {
        console.warn('[AuthService] The server did not end the session:', err);
        return of(undefined);
      }),
    );
  }

  /**
   * Discards the tokens and any simulated session.
   */
  clearSession(): void {
    this.tokens.clear();
    localStorage.removeItem(this.STORAGE_KEY);
  }
}

