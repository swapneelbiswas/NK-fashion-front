import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { AuthState } from '@services/auth/auth-role';
import { AuthService } from '@services/auth/auth-service';

describe('Demo login', () => {
  const wasMock: boolean = environment.mock_auth;
  let auth: AuthService;

  beforeEach(() => {
    environment.mock_auth = true;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    environment.mock_auth = wasMock;
    auth.clearSession();
  });

  /**
   * Logs in from the admin page against one cashier account.
   *
   * @param password The password to try.
   * @returns The auth state or the error.
   */
  function login(password: string): AuthState | HttpErrorResponse | undefined {
    let result: AuthState | HttpErrorResponse | undefined;
    auth.loginApi({ user_id: ' Cashier ', password, role: '0' }).subscribe({
      next: (state) => (result = state),
      error: (error) => (result = error),
    });
    TestBed.inject(HttpTestingController)
      .expectOne('/assets/data/users.json')
      .flush({ users: [{ user_id: 'cashier', password: 'right', role: 'cashier', name: 'C' }] });
    return result;
  }

  it('refuses a wrong password', async () => {
    expect((login('wrong') as HttpErrorResponse).status).toBe(401);
    auth.me().subscribe((state) => expect(state).toBeNull());
  });

  it("gives the account's own role, whichever login page was used", () => {
    expect((login('right') as AuthState).role).toBe('cashier');
  });
});
