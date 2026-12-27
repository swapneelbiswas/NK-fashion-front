import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Login } from '@pages/common/login/login';
import { AclService } from '@services/acl/acl.service';
import { AuthState } from '@services/auth/auth-role';
import { AuthService } from '@services/auth/auth-service';
import { SessionSyncService } from '@services/auth/session-sync-service';

describe('Login', () => {
  for (const role of ['admin', 'manager', 'cashier', 'customer']) {
    it(`lets a ${role} log in with a user ID and password`, () => {
      const state: AuthState = { role: 'admin', allowedPages: [], allowedActions: [] };
      const loginApi: jasmine.Spy = jasmine.createSpy('loginApi').and.returnValue(of(state));
      TestBed.configureTestingModule({
        imports: [Login],
        providers: [
          provideRouter([]),
          { provide: AuthService, useValue: { loginApi } },
          { provide: SessionSyncService, useValue: { notifyChange: (): void => undefined } },
          {
            provide: AclService,
            useValue: {
              resolveCanonicalRole: (name: string): string => name,
              getRoleConfigSync: (): null => null,
              getDefaultRoute: (): string => '/',
            },
          },
          { provide: ActivatedRoute, useValue: { snapshot: { data: { role }, paramMap: new Map() } } },
        ],
      });
      const fixture: ComponentFixture<Login> = TestBed.createComponent(Login);
      fixture.detectChanges();
      const page: HTMLElement = fixture.nativeElement;

      for (const [name, value] of [['userId', 'user1'], ['password', 'pw']]) {
        const input: HTMLInputElement = page.querySelector(`[formcontrolname=${name}]`)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();

      expect(loginApi).toHaveBeenCalledOnceWith(
        jasmine.objectContaining({ user_id: 'user1', password: 'pw' }),
      );
    });
  }
});
