# CLAUDE.md — NK Fashions Frontend

Angular 21 frontend for **NK Fashions**, an ethnic boutique (sarees, kurta sets, jewellery). It has a public storefront, a POS cashier terminal, a store manager portal, a customer portal and an admin center. The backend is a .NET Web API.

> **Heads-up:** the codebase began as a fork of an older hospital-delivery app called "Koyama Shokai". Leftovers from it are still everywhere: `hospital`, `room`, `leader`, `job`, `service_set`, `option` and `classification` services and models, `jp-localization.ts`, and route and page keys like `hospital-list`, `delivery-request-list` and `bill-closing`. [docs/development/rules.md](docs/development/rules.md) and [docs/legacy/](docs/legacy/) still describe that old app. Treat those parts as legacy. The **current NK domain** lives in `models/nk-fashion.model.ts` and in the `product`, `category`, `brand`, `metal`, `jewellery` and `health` services.

## Commands

| Command | Notes |
| --- | --- |
| `npm start` | Runs `ng lint` first, then `ng serve` on http://localhost:4200 (with `proxy.conf.json`). **A lint error stops the server from starting.** |
| `npm run start:api` | Same, but with real accounts and data (`environment.api.ts`); needs the backend on http://localhost:5173 |
| `npm run build` | Lint, then `ng build` |
| `npm run lint` | Run this after every edit to catch rule violations early |
| `npm run g:page <role>/<name>` | Creates `src/app/pages/<role>/<name>` (wraps `ng g component`) |
| `npm run g:service <name>` / `g:shared-component <name>` / `g:interceptor <name>` | Use these instead of `ng g` |
| `npm test` | Karma/Jasmine. Specs sit next to the code: token auth, ACL, guards, login, shop cart and POS calculations |

## Stack and hard rules (enforced by ESLint, see `.eslintrc.json`)

- Standalone components, Angular `@if`/`@for` control flow (never `*ngIf`/`*ngFor`), and RxJS. No NgRx, and signals are not used yet.
- **Path aliases only, no relative imports:** `@env/*`, `@models/*`, `@pages/*`, `@routing/*`, `@services/*`, `@shared-components/*`, `@utils/*`, `@interceptors/*`.
- **An explicit type on every `const`/`let`**, including ones holding a function result: `const x: Foo = make();`
- **No `any`** and **no empty string literal `''`**. Use `null`/`undefined`, or add `// eslint-disable-next-line no-restricted-syntax` where it can't be avoided, as `constants.ts` does.
- **JSDoc on every class, method and function**, with `@param`/`@returns`.
- No unused vars, `prefer-const`. Constructor injection is allowed (`prefer-inject` is off).
- Styling: Tailwind 3 used through `@apply` in component `.scss`. **No inline Tailwind classes in HTML.** Shared styles are in `src/app/styles/*.scss` (`_portal.scss` holds the layout, tabs and tables of the four portals; colours come from the tokens in `theme.scss`), and `public/assets/css` holds Font Awesome (`fa-*` icons).
- After async work, call `this.cd.detectChanges()` (components use a `ChangeDetectorRef`). For several API calls in parallel, use `forkJoin` with `catchError(() => of(fallback))` on each call.
- Handle the loading and error state for every API call.

## Layout (`src/app`)

```
app.config.ts         providers: router, HttpClient + authInterceptor, ACL loading, initAuth, RoleRouteEnforcer
routing/app.routes.ts all routes (one flat file)
pages/
  common/landing      public storefront (API products; falls back to /assets/data/products.json)
  common/product-details  /product/:id, see docs/features/common/product-details.md
  common/register, common/accept-invitation  customer sign-up and staff invitations
  common/login        role-aware login (title/image come from ACL config)
  admin/dashboard     ~1.4k-line component, internal tabs: AdminTab = locations|products|brands-categories|jewellery|pos|staff|audit
  cashier/terminal    POS; CashierTab = terminal|parked|history|returns|catalog|shift; barcode → jewelleryService.getJewelleryItemByBarcode
  manager/dashboard   inventory/metrics tabs (API products + variants)
  customer/portal     customer hub (orders, details and custom dresses from the API; samples with demo accounts)
services/
  auth/*              AuthService (login/refresh; simulated while mock_auth is true), TokenStorageService, guards, interceptor
  acl/acl.service.ts  loads /assets/data/acl.json (fallback ACL inline): per-role allowedPages, permissions, navigation
  product|category|brand|metal|jewellery|health|inventory|store-location|store-order|admin-order|
  admin-dashboard|customer|account|employee|barcode|custom-dress   ← real NK API services
  storefront, cart     what the shop shows, and the shopping bag
  everything else     legacy hospital app (uses environment.api_url)
shared-components/*-panel   admin tabs shown with real accounts (extend PanelBase, `@utils/panel-base`)
models/nk-fashion.model.ts   NK API types and enum label maps (PRODUCT_TYPE_LABELS, JEWELLERY_ITEM_STATUS_LABELS…)
shared-components/    header, portal-header (title + logged-in user), sidebar (driven by ACL navigation), loader, toaster, error-card
utils/constants.ts    AppRoutes (+ *_CHILDREN) — add new route paths here
utils/global/global-service.ts  GlobalUiService (toasts / error cards)
```

The portal pages switch views with an internal `activeTab`. Several routes point at the **same component**: `route.data.page` picks the tab (`PAGE_TABS` in the admin, manager and customer components; the cashier terminal uses the route path). `PortalReuseStrategy` keeps the component alive between those routes, so read route data by subscribing, not from the snapshot.

## Routing and auth

- Sections are `/admin`, `/manager`, `/cashier` and `/customer`. Each section root (`''`) shows `Login` through `SectionEntryGuard` with `data.role`. Portal routes use `canActivate: [RoleGuard, PageGuard]` and `data: { page, role }`.
- `PageGuard` allows a route only when `data.page` is in the user's `AuthState.allowedPages`, which comes from `acl.json` (loaded once at startup; `FALLBACK_ACL` is used if that fails). **When you add a page, add its key to that role's `allowedPages` and `navigation` in `public/assets/data/acl.json`, and also in `FALLBACK_ACL`.**
- The old paths `/leader`, `/staff` and `/hospital-staff` redirect to `/manager`, `/cashier` and `/customer`.
- `ROLE_MAP`: `'0'` admin, `'1'` manager, `'2'` cashier, `'3'` customer.
- `environment.mock_auth` picks the login mode. `true` (local and dev builds) logs in with the demo accounts in `public/assets/data/users.json` (`DemoUserService`; listed in `docs/development/demo-accounts.md`, keep both in step); `false` (stage and prod) uses `/api/Auth/login` and `/api/Auth/refresh`. The expected API contract is in `docs/features/common/authentication.md`.
- With real auth, the role comes from the access token's claims. `TokenStorageService` keeps the access token in memory and the refresh token in `localStorage`.
- The `authInterceptor` adds the access token to API requests. On an expired-token 401 it refreshes once, retries, and otherwise clears the session and sends the user to their role's login page.

## API

- The spec is in `docs/api/openapi.json`, copied from the backend's `/swagger/v1/swagger.json`. Besides orders, customers, stock, locations, employees and custom dresses, it covers `/api/brands`, `/api/categories` (+`/tree`), `/api/products` (+`/{id}/variants`), `/api/metaltypes`, `/api/metalpurities`, `/api/metalrates` (+`/current`), `/api/jewellerydetails` and `/api/jewellery-items` (+`/barcode/{barcode}`, `/{id}/status`).
- NK services call **relative `/api/...` URLs** with `withCredentials: true`. The dev proxy (`proxy.conf.json`) sends `/api` and `/uploads` to `http://localhost:5173`. Show errors with `apiErrorMessage` from `@utils/api-error`.
- Legacy services use `environment.api_url`. `src/environments/environment.ts` has a `target` switch, currently `'dev'`, which points at `http://localhost:5263`.
- `npm run generate:models` generates code from `rest_api.yml`, which is the **legacy** spec. NK models are written by hand in `nk-fashion.model.ts`, so don't regenerate over them.

- **Money:** prices are in AUD and include 10% GST. Use the `money` pipe, `formatMoney`, `toMoney` and `includedGst` from `@utils/money`; never write a currency symbol or tax rate in a page.
- **Orders:** with real accounts the shop and the register sell through `StoreOrderService` (draft → confirm → complete). Jewellery is sold by the piece (`jewelleryItemId`).
- **No API yet:** refunds, shifts, discounts, payments, purchase orders, the audit log, wishlist and loyalty. The register's journal and shifts stay on the device (`PosDataService`); demo shop orders use `OrderService` (`orders.json` plus `localStorage`). `environment.mock_data` controls whether the POS may sell demo products and the shop may take demo orders.

## Recipe for a new NK service

Copy `services/product/product.service.ts`: `@Injectable({ providedIn: 'root' })`, a `private readonly apiUrl: string = '/api/<x>'`, typed `HttpClient` calls with `{ withCredentials: true }`, and JSDoc on every method. Put request and response types in `models/nk-fashion.model.ts`.

## Docs

- [docs/INDEX.md](docs/INDEX.md): start here. Put new documents in the matching `docs/` folder and add them to the index
- `docs/roles/*`, `docs/features/*`: how features and roles are meant to work
- [docs/planning/](docs/planning/): target architecture, platform specification and requirements notes
- [docs/design/storefront-design-plan.md](docs/design/storefront-design-plan.md): storefront visual direction
- `.agents/workflows/*.md`: step-by-step recipes (they assume the old app's conventions in places)

## Git

- `main` is the default branch. Work goes on `dev`: one branch per issue (`fix/...`, `feature/...`, `docs/...`), merged into `dev` with `--no-ff`.
- Commit only when asked.
