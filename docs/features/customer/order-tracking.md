# Orders Tracking (Customer Portal)

Registered customers track their shopping purchases and order delivery states from this panel.

---

## Data Model

An `Order` consists of:
* `id` (guid): Unique identifier.
* `orderNumber` (string): Human-readable code (e.g. `NF-2026-8809`).
* `customerId` (guid): Target customer record.
* `status` (enum): Delivery status stages (`Pending` \| `Processing` \| `Shipped` \| `Delivered` \| `Returned` \| `Refunded`).
* `totalAmount` (decimal): Order total.
* `trackingNumber` (string): Courier reference number.
* `createdAt` (datetime): Timestamp.

---

## Workflows

1. **Status Progression**: When warehouse staff packages and ships an order, the status increments to `Shipped` and updates the courier tracking number.
2. **Dashboard Render**: Customers view a dashboard showing active purchases, courier tracking links, and duplicate receipt download links.

---

## Current data source

The backend has no order API yet. `OrderService` reads example orders from `public/assets/data/orders.json` and saves new ones in this browser (`localStorage`, key `nk_orders_aud`); the store doesn't receive them. The shop only takes orders while `mock_data` is `true` (local and dev builds). Otherwise the bag says that online ordering isn't available.
