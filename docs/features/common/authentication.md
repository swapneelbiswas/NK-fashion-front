# Authentication, Routing & Roles

## Overview

Authentication uses a short-lived JWT access token and a refresh token, both issued by `/api/Auth`. There are four system roles: `admin` (System Administrator), `manager` (Store Manager), `pos` (POS Cashier), and `customer` (Registered Customer).

---

## Login flow

Each section root (`/admin`, `/manager`, `/cashier`, `/customer`) shows the login page. Every role signs in with an email address (or phone number) and a password.

On submit, `AuthService.loginApi()` posts to `/api/Auth/login` and stores the returned tokens. The user's role comes from the access token, not from the login page they used. On success, the app routes to:

| Role | Home route |
| --- | --- |
| System Admin | `/admin/summary` |
| Store Manager | `/manager/summary` |
| POS Cashier | `/cashier/terminal` |
| Registered Customer | `/customer/portal` |

---

## API contract

Checked against the running API. Property names are camelCase; the full contract is in [openapi.json](../../api/openapi.json).

| Endpoint | Request body | 200 response |
| --- | --- | --- |
| `POST /api/Auth/login` | `{ identifier, password }` | `{ accessToken, refreshToken }` |
| `POST /api/Auth/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| `POST /api/Auth/logout` | `{ refreshToken }` | Ends the session on the server |

New customers sign up at `/register` with a code sent by email. Staff open the link in their invitation, `/accept-invitation`. Both emails need Mailgun to be set up on the backend.

* The access token is a JWT with an `exp` claim and a role claim (`role` or the ASP.NET role URI). The API's roles are `SuperAdmin` and `Admin` (both open `/admin`), `Staff` (`/cashier`) and `Customer`. It has no store manager role, so `/manager` is only reachable with demo accounts.
* Optional name and email claims are shown in the sidebar.
* An invalid login or refresh returns an error status such as 401. A `{ message }` body on login is shown to the user.
* Return 403, not 401, when a signed-in user lacks permission. A 401 on a fresh token ends the session.

Run `npm run start:api` to use these endpoints; it builds with `environment.api.ts`, where `mock_auth` is `false`. With plain `npm start`, login checks the [demo accounts](../../development/demo-accounts.md) in `public/assets/data/users.json`. That file is public, so never put real passwords in it.

### Expired tokens

`authInterceptor` sends `Authorization: Bearer <accessToken>` with every API request. When a request gets a 401 because the token expired, it calls `/api/Auth/refresh`, replaces both tokens and retries the request once. Parallel requests share one refresh, and a browser lock stops two tabs from using the same refresh token at once. If the refresh fails, the session is cleared and the user goes to their role's login page.

### Token storage

The access token is kept in memory only. The refresh token is in `localStorage` so the session survives a reload and is shared between tabs, which means an XSS bug could expose it. An `HttpOnly` cookie would be safer but needs backend support.

---

## Session restore on page refresh

An app initializer calls `AuthService.me()`, which uses the stored refresh token to get a new token pair and rebuilds the `AuthState` from it. `RoleRouteEnforcer` handles post-bootstrap route redirects (e.g. redirecting logged-in users away from the public storefront homepage or login routes).

---

## Guards

* **`RoleGuard`**: Applied to `/admin`, `/manager`, `/cashier`, and `/customer`. Redirects unauthenticated sessions or redirects mismatched roles to their correct homes.
* **`GuestGuard`**: Applied to public guest pages and login pages to redirect already logged-in users.
* **`PageGuard`**: Applied to every portal route to verify permissions against `allowedPages` arrays. If missing, redirects to sibling paths.

---

## Permissions (ACL) model

Role permissions are server-driven. Each route's `data: { page: '...' }` key in `app.routes.ts` is checked against the user's `allowedPages` array, which integrates with the [ACL Page](../admin/acl.md).
