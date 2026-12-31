import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '@env/environment';
import { AuthState } from '@services/auth/auth-role';
import { AuthService } from '@services/auth/auth-service';
import { AuthStateService } from '@services/auth/auth-state';
import { authInterceptor } from '@services/auth/auth.interceptor';
import { TokenStorageService } from '@services/auth/token-storage.service';

const ROLE_URI: string = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';
const UNAUTHORIZED: { status: number; statusText: string } = { status: 401, statusText: 'Unauthorized' };

/**
 * Builds an unsigned JWT.
 *
 * @param id Makes the token unique.
 * @param secondsLeft Seconds until it expires.
 * @param role Role claim value.
 * @returns The encoded token.
 */
function jwt(id: string, secondsLeft: number, role: string = 'Admin'): string {
  const exp: number = Math.floor(Date.now() / 1000) + secondsLeft;
  return `h.${btoa(JSON.stringify({ jti: id, exp, [ROLE_URI]: role, email: 'a@nk.test' }))}.s`;
}

/**
 * Lets pending promises (the refresh lock) settle.
 *
 * @returns Promise resolving shortly after.
 */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 30));
}

describe('token authentication', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let tokens: TokenStorageService;
  let auth: AuthService;
  let authState: AuthStateService;
  const wasMock: boolean = environment.mock_auth;
  const expired: string = jwt('old', -60);
  const fresh: string = jwt('new', 900);

  beforeEach(() => {
    environment.mock_auth = false;
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    tokens = TestBed.inject(TokenStorageService);
    auth = TestBed.inject(AuthService);
    authState = TestBed.inject(AuthStateService);
    tokens.save({ accessToken: expired, refreshToken: 'r1' });
    authState.set({ role: 'admin', allowedPages: [], allowedActions: [] });
  });

  afterEach(() => {
    backend.verify();
    environment.mock_auth = wasMock;
    localStorage.clear();
  });

  it('sends the token to our API only', () => {
    http.get('/api/brands').subscribe();
    http.get('/assets/data/products.json').subscribe();
    http.get('https://example.com/api/x').subscribe();
    expect(backend.expectOne('/api/brands').request.headers.get('Authorization')).toBe(`Bearer ${expired}`);
    expect(backend.expectOne('/assets/data/products.json').request.headers.has('Authorization')).toBeFalse();
    expect(backend.expectOne('https://example.com/api/x').request.headers.has('Authorization')).toBeFalse();
  });

  it('refreshes once for parallel 401s, replaces both tokens and retries', async () => {
    const results: unknown[] = [];
    http.get('/api/brands').subscribe((r) => results.push(r));
    http.post('/api/products', { name: 'x' }).subscribe((r) => results.push(r));
    backend.expectOne('/api/brands').flush(null, UNAUTHORIZED);
    backend.expectOne('/api/products').flush(null, UNAUTHORIZED);
    await settle();

    const refresh: TestRequest = backend.expectOne('/api/Auth/refresh');
    expect(refresh.request.body).toEqual({ refreshToken: 'r1' });
    expect(refresh.request.headers.has('Authorization')).toBeFalse();
    refresh.flush({ accessToken: fresh, refreshToken: 'r2' });
    await settle();

    const retried: TestRequest = backend.expectOne('/api/products');
    expect(retried.request.body).toEqual({ name: 'x' });
    expect(retried.request.headers.get('Authorization')).toBe(`Bearer ${fresh}`);
    retried.flush('p');
    backend.expectOne('/api/brands').flush('b');
    expect(results.sort()).toEqual(['b', 'p']);
    expect(tokens.accessToken).toBe(fresh);
    expect(tokens.refreshToken).toBe('r2');
  });

  it('clears the session when refresh fails', async () => {
    let status: number = 0;
    http.get('/api/brands').subscribe({ error: (e) => (status = e.status) });
    backend.expectOne('/api/brands').flush(null, UNAUTHORIZED);
    await settle();
    backend.expectOne('/api/Auth/refresh').flush(null, UNAUTHORIZED);
    await settle();
    expect(status).toBe(401);
    expect(authState.get()).toBeNull();
    expect(tokens.refreshToken).toBeNull();
  });

  it('retries only once', async () => {
    http.get('/api/brands').subscribe({ error: () => undefined });
    backend.expectOne('/api/brands').flush(null, UNAUTHORIZED);
    await settle();
    backend.expectOne('/api/Auth/refresh').flush({ accessToken: fresh, refreshToken: 'r2' });
    await settle();
    backend.expectOne('/api/brands').flush(null, UNAUTHORIZED);
    await settle();
    expect(authState.get()).toBeNull();
  });

  it('keeps the session when the retried request fails for another reason', async () => {
    let status: number = 0;
    http.get('/api/brands').subscribe({ error: (e) => (status = e.status) });
    backend.expectOne('/api/brands').flush(null, UNAUTHORIZED);
    await settle();
    backend.expectOne('/api/Auth/refresh').flush({ accessToken: fresh, refreshToken: 'r2' });
    await settle();
    backend.expectOne('/api/brands').flush(null, { status: 500, statusText: 'Error' });
    expect(status).toBe(500);
    expect(authState.get()).not.toBeNull();
    expect(tokens.refreshToken).toBe('r2');
  });

  it('does not refresh when a valid token is rejected for another reason', async () => {
    tokens.save({ accessToken: fresh, refreshToken: 'r1' });
    http.get('/api/brands').subscribe({ error: () => undefined });
    backend.expectOne('/api/brands').flush(null, {
      ...UNAUTHORIZED,
      headers: { 'WWW-Authenticate': 'Bearer error="invalid_token", error_description="The signature is invalid"' },
    });
    await settle();
    backend.expectNone('/api/Auth/refresh');
    expect(authState.get()).toBeNull();
  });

  it('does not restore a session that was logged out during a refresh', async () => {
    http.get('/api/brands').subscribe({ error: () => undefined });
    backend.expectOne('/api/brands').flush(null, UNAUTHORIZED);
    await settle();
    auth.logout().subscribe();
    expect(backend.expectOne('/api/Auth/logout').request.body).toEqual({ refreshToken: 'r1' });
    backend.expectOne('/api/Auth/refresh').flush({ accessToken: fresh, refreshToken: 'r2' });
    await settle();
    expect(tokens.refreshToken).toBeNull();
    expect(tokens.accessToken).toBeNull();
  });

  it('logs in with the role from the token', () => {
    let state: AuthState | undefined;
    auth.loginApi({ user_id: 'a@nk.test', password: 'pw', role: '0' }).subscribe((s) => (state = s));
    const login: TestRequest = backend.expectOne('/api/Auth/login');
    expect(login.request.body).toEqual({ identifier: 'a@nk.test', password: 'pw' });
    login.flush({ accessToken: jwt('c', 900, 'Customer'), refreshToken: 'r9' });
    expect(state?.role).toBe('customer');
    expect(tokens.refreshToken).toBe('r9');
  });

  it('restores the session on startup', async () => {
    let state: AuthState | null | undefined;
    auth.me().subscribe((s) => (state = s));
    await settle();
    backend.expectOne('/api/Auth/refresh').flush({ accessToken: fresh, refreshToken: 'r2' });
    await settle();
    expect(state?.role).toBe('admin');
  });
});
