# Cashier Terminal (POS)

The POS cashier interface is optimized for high-speed counter transactions, keyboard actions, and barcode scanner inputs.

---

## Layout

A split terminal screen contains:
1. **Left Cart Panel**: Grid showing items in the checkout cart, quantities, retail prices, discounts, and line totals.
2. **Right Action Pad**:
   - Customer selector and search field.
   - Numerical input keypad (speeds up manual price/qty entries).
   - Coupon codes field.
   - **Payment Panel**: Split buttons for Payment type (`Cash` \| `Card` \| `Split Payment`).

---

## Workflows

1. **Barcode Scanner Listener**: The terminal listens to window keyboard events. When it detects rapid numeric entry ending in `Enter`, it queries variant lookup endpoints, adding items to the cart.
2. **Split Payments**: If a customer pays part cash, part credit card, the cashier specifies cash input; the terminal computes card balance dues and tracks the transaction split.
3. **Transaction Completion**: Finalizing transaction calls `/api/orders/pos/checkout`, updating physical inventory stock and printing to the receipt printer.

---

## Currency, GST and receipt

* All prices are in Australian dollars and include 10% GST, so the GST on the receipt is one eleventh of the total. The currency, GST rate and value of a loyalty point ($0.02) are set in `src/app/utils/money.ts`. Show amounts with the `money` pipe.
* The register doesn't sell jewellery that the API prices in another currency.
* The store address and ABN on the receipt are placeholders in `RECEIPT_STORE` (`src/app/utils/constants.ts`). Fill in the real ones before issuing tax invoices.
* The demo prices are placeholders too, not converted rupee prices.

---

## Current data source

The backend has no order, return or shift API yet. `PosDataService` starts from `public/assets/data/pos.json` and saves sales, refunds, parked orders and cash movements in this browser (`localStorage`, key `nk_pos_records_aud`), so other devices don't see them. Delete that key to go back to the demo data.

* With `mock_data: true` (local and dev builds) the terminal sells the products and jewellery in `pos.json` when the API has none. With `false` it shows an error instead.
* Refunds need the `pin` of a manager or admin in `public/assets/data/users.json`. The file is public, so the PIN must move to the backend before real use.
* **Close Shift** carries the cash in the drawer over as the next opening float.
