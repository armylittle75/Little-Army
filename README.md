# Little Army — Storefront + Commerce Backend

## Run locally

```bash
npm install
# Windows PowerShell
$env:ADMIN_PASSWORD="Use-A-Long-Random-Password"
npm start
```

Storefront: http://localhost:3000/  
Admin: http://localhost:3000/admin.html

**Before public deployment:** set a strong `ADMIN_PASSWORD`; the built-in development fallback is not safe for a public server. Use HTTPS, regular off-site backups, and a managed database for a busy live store. This build continues to use the project's JSON-file data store; it is suitable for a small single-instance shop, not concurrent multi-server/high-volume operation. No card/payment gateway credentials or courier account are included, so online payment capture and live courier booking require provider accounts and credentials.

## Backend capabilities

- Product/category catalogue, product search, product details, sizes, discounts and promo codes.
- Server-side order pricing, bundle/deal validation, promo checks, city-based shipping quotes and payment-method selection.
- Idempotency-key support on order creation to reduce duplicate checkout submissions.
- Optional size-level inventory tracking, stock checks at checkout and stock movement history.
- Customer records built from orders, cart synchronization and abandoned-cart visibility.
- Order lifecycle, payment status, courier/tracking fields and order history.
- Return/exchange requests with phone ownership check and configurable return window; admin review workflow.
- Admin dashboard metrics, sales reports, CSV order export, JSON backup/restore and audit log.
- Newsletter subscribers, SEO metadata, sitemap and robots endpoints.
- Basic API throttling and common security response headers.

## Main public API

- `GET /api/products`, `GET /api/categories`, `GET /api/search?q=...`
- `POST /api/orders` (send `Idempotency-Key` header where possible)
- `GET /api/orders/:id`
- `POST /api/promo/validate`
- `POST /api/shipping/quote`
- `GET /api/payment-methods`
- `POST /api/carts/sync`
- `POST /api/returns`
- `POST /api/bundle/quote`, `POST /api/bargain`

## Admin API

Admin routes require the `password` field/query parameter used by the existing admin panel. Keep that password private and set it through `ADMIN_PASSWORD` in the hosting environment.

- `GET /api/admin/dashboard`, `/api/admin/orders`, `/api/admin/customers`, `/api/admin/carts`
- `GET /api/admin/inventory`, `PATCH /api/admin/inventory/:id`, `GET /api/admin/inventory/movements`
- `GET/POST /api/admin/shipping`
- `GET/POST /api/admin/payment-methods`
- `GET /api/admin/returns`, `PATCH /api/admin/returns/:id`
- `GET /api/admin/reports/sales`, `GET /api/admin/export/orders.csv`
- `GET /api/admin/audit-log`, `GET /api/admin/backup`, `POST /api/admin/restore`
- Existing product, category, size, promo, settings and order-management routes remain available.

For inventory, set `trackInventory: true` on a product and populate `stock` with quantities keyed by size (for example `{ "S": 4, "M": 8 }`). Orders are rejected when a tracked size has insufficient stock. Products without tracking enabled retain the previous unlimited-stock behavior.

## Customer activity analytics

The admin dashboard includes a **Customer Tracking** tab. It reports anonymous visitor sessions, pages visited, product views, clicks, add-to-cart activity, checkout starts, device type, popular pages/products, and known customer/order information when a visitor places an order.

Visitors are shown an analytics notice and can Allow or Reject tracking. If they reject, browser activity is not sent. The tracker does not collect passwords, payment card data, form contents, or raw IP addresses. A visitor session is linked to a customer profile only when the checkout order includes that browser's visitor ID.

Tracking data is stored in `data.json` alongside store data. Protect this file and keep it out of public Git repositories/backups shared with third parties because it can contain customer contact/address and activity history. Use a strong `ADMIN_PASSWORD` environment variable before deployment.
