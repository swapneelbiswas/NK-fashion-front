# Authentication, Routing & Roles

## Overview

Authentication uses a short-lived JWT access token and a refresh token, both issued by `/api/Auth`. There are four system roles: `admin` (System Administrator), `manager` (Store Manager), `pos` (POS Cashier), and `customer` (Registered Customer).

---

## Login flow

The login page lives at `/login/:userType`, where `:userType` is one of `admin | leader | staff | hospital-staff` (internally mapped in the codebase as `admin | manager | pos | customer` in the retail context). This parameter serves as a UI layout and configuration hint.

* **Admin / Manager / Customer**: Form requires `email` + `password`.
* **POS Cashier**: Form requires a user ID and password, like the other roles.

On submit, `AuthService.loginApi()` posts to `/api/Auth/login` and stores the returned tokens. The user's role comes from the access token, not from the login page they used. On success, the app routes to:

| Role | Home route |
| --- | --- |
| System Admin | `/admin/summary` |
| Store Manager | `/manager/summary` |
| POS Cashier | `/pos/terminal` |
| Registered Customer | `/account/orders` |

---

## API contract

The frontend expects the following. Only the `/api/Auth/refresh` path has been confirmed with the backend; the rest are assumptions to check. Property names are camelCase.

| Endpoint | Request body | 200 response |
| --- | --- | --- |
| `POST /api/Auth/login` | `{ email, password }` | `{ accessToken, refreshToken }` |
| `POST /api/Auth/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |

* The access token is a JWT with an `exp` claim and a role claim (`role` or the ASP.NET role URI). The role is `Admin`, `Manager`, `Cashier` or `Customer` (any case), or its number from `0` to `3`.
* Optional name and email claims are shown in the sidebar.
* An invalid login or refresh returns an error status such as 401. A `{ message }` body on login is shown to the user.
* Return 403, not 401, when a signed-in user lacks permission. A 401 on a fresh token ends the session.

Set `mock_auth: false` in `src/environments/environment.ts` (and `environment.dev.ts`) to use these endpoints. While it is `true`, login checks the [demo accounts](../../development/demo-accounts.md) in `public/assets/data/users.json`. That file is public, so never put real passwords in it.

### Expired tokens

`authInterceptor` sends `Authorization: Bearer <accessToken>` with every API request. When a request gets a 401 because the token expired, it calls `/api/Auth/refresh`, replaces both tokens and retries the request once. Parallel requests share one refresh, and a browser lock stops two tabs from using the same refresh token at once. If the refresh fails, the session is cleared and the user goes to their role's login page.

### Token storage

The access token is kept in memory only. The refresh token is in `localStorage` so the session survives a reload and is shared between tabs, which means an XSS bug could expose it. An `HttpOnly` cookie would be safer but needs backend support.

---

## Session restore on page refresh

An app initializer calls `AuthService.me()`, which uses the stored refresh token to get a new token pair and rebuilds the `AuthState` from it. `RoleRouteEnforcer` handles post-bootstrap route redirects (e.g. redirecting logged-in users away from the public storefront homepage or login routes).

---

## Guards

* **`RoleGuard`**: Applied to `/admin`, `/manager`, `/pos`, and `/account`. Redirects unauthenticated sessions or redirects mismatched roles to their correct homes.
* **`GuestGuard`**: Applied to public guest pages and login pages to redirect already logged-in users.
* **`PageGuard`**: Applied to every portal route to verify permissions against `allowedPages` arrays. If missing, redirects to sibling paths.

---

## Permissions (ACL) model

Role permissions are server-driven. Each route's `data: { page: '...' }` key in `app.routes.ts` is checked against the user's `allowedPages` array, which integrates with the [ACL Page](../admin/acl.md).
