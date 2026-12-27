import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { UserType } from '@services/auth/auth-role';
import { AuthStateService } from '@services/auth/auth-state';
import { RoleRouteEnforcer } from '@services/auth/role-route-enforcer.service';

describe('RoleRouteEnforcer', () => {
  for (const [role, expected] of [
    ['customer', '/landing'],
    ['cashier', '/cashier/terminal'],
  ] as Array<[UserType, string]>) {
    it(`leaves a signed-in ${role} who opens the shop on ${expected}`, async () => {
      TestBed.configureTestingModule({
        providers: [provideRouter([{ path: '**', children: [] }])],
      });
      TestBed.inject(RoleRouteEnforcer);
      const authState: AuthStateService = TestBed.inject(AuthStateService);
      authState.set({ role, allowedPages: [], allowedActions: [] });
      authState.markReady();

      const harness: RouterTestingHarness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/landing');
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe(expected);
    });
  }
});
