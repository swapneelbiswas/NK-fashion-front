import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, RouteReuseStrategy } from '@angular/router';
import { map } from 'rxjs';

import { routes } from '@routing/app.routes';
import { PortalReuseStrategy } from '@routing/portal-reuse.strategy';
import { AclService } from '@services/acl/acl.service';
import { AuthService } from '@services/auth/auth-service';
import { AuthStateService } from '@services/auth/auth-state';
import { authInterceptor } from '@services/auth/auth.interceptor';
import { initAuth } from '@services/auth/init-auth';
import { RoleRouteEnforcer } from '@services/auth/role-route-enforcer.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: RouteReuseStrategy, useExisting: PortalReuseStrategy },
    provideHttpClient(withInterceptors([authInterceptor])),

    provideAppInitializer(() => {
      const auth: AuthService = inject(AuthService);
      const authState: AuthStateService = inject(AuthStateService);

      // Permissions, menus and login texts are read synchronously, so the
      // ACL file has to be in place before the first page opens.
      return inject(AclService)
        .loadAcl()
        .pipe(
          map((): void => {
            // Fire-and-forget: bootstrap must not wait on this network round
            // trip. Guards wait for it; RoleRouteEnforcer (below) corrects
            // the route once it resolves.
            void initAuth(auth, authState)();
          }),
        );
    }),
    provideAppInitializer(() => {
      // Eagerly instantiate so its constructor starts listening for auth
      // state changes from app startup, not just on first injection.
      inject(RoleRouteEnforcer);
    }),
  ],
};

