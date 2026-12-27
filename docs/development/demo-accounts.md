# Demo accounts

Use these to log in while the backend's login API isn't ready. Start the app with `npm start`, then open the login page for the role.

| Role | Login page | User ID | Password | Refund PIN |
| --- | --- | --- | --- | --- |
| Admin | [/admin](http://localhost:4200/admin) | `admin` | `demo-admin` | `9021` |
| Manager | [/manager](http://localhost:4200/manager) | `manager` | `demo-manager` | `4826` |
| Cashier | [/cashier](http://localhost:4200/cashier) | `cashier` | `demo-cashier` | — |
| Customer | [/customer](http://localhost:4200/customer) | `customer` | `demo-customer` | — |

* The user ID can be typed in capitals or small letters. The password must match exactly.
* The account decides the role. For example, the cashier account opens the cashier terminal from any login page.
* The **refund PIN** is asked for in the POS under **Returns & Refunds**. A cashier needs a manager's or admin's PIN to give a refund.

> **These accounts are public.** Anyone who can open the app can read them. Never put a real password or PIN here or in `users.json`.

## Where they work

| Build | Login |
| --- | --- |
| Local (`npm start`) and dev | Demo accounts |
| Stage and production | The real `/api/Auth/login`. The passwords here don't work, but the POS still checks refund PINs against `users.json` until the backend can do it. |

The `mock_auth` setting in `src/environments/` controls this. Set it to `false` when the login API is ready.

## Change or add an account

Edit [`public/assets/data/users.json`](../../public/assets/data/users.json), reload the app and log in again. Update the table above to match. `role` must be `admin`, `manager`, `cashier` or `customer`, and `pin` only works for managers and admins.

## Start again with fresh demo data

POS records and shop orders are saved in your browser. To delete them, open the browser console (F12) on the app and run:

```js
['nk_pos_records_aud', 'nk_orders_aud'].forEach((key) => localStorage.removeItem(key));
location.reload();
```
