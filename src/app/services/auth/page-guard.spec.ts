import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@routing/app.routes';
import { AuthStateService } from '@services/auth/auth-state';

describe('PageGuard', () => {
  /**
   * Opens a URL as a cashier.
   *
   * @param allowedPages Pages the cashier may open.
   * @param url URL to open.
   * @returns The URL the router ends up on.
   */
  async function open(allowedPages: string[], url: string): Promise<string> {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    const authState: AuthStateService = TestBed.inject(AuthStateService);
    authState.set({ role: 'cashier', allowedPages, allowedActions: [] });
    authState.markReady();
    const harness: RouterTestingHarness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  it('opens an allowed page', async () => {
    expect(await open(['option-list'], '/cashier/option-list')).toBe('/cashier/option-list');
  });

  it('redirects from a page that is not allowed to one that is', async () => {
    expect(await open(['service-list'], '/cashier/terminal')).toBe('/cashier/service-list');
  });
});
