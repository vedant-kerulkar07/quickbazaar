# Backend API notes

## Customer shop discovery coverage

`GET /api/shops?search=&city=&page=&limit=` retains its existing public,
paginated behavior while `QUICKBAZAAR_DISCOVERY_COVERAGE_ENABLED` is unset or
set to `false` (the default). Set this backend environment variable to `true`
to enable address-aware coverage evaluation. The backend flag is authoritative;
frontend presentation flags do not authorize or determine serviceability.

When enabled, provide an authenticated customer's saved `addressId`:

`GET /api/shops?addressId=42&search=&city=&page=&limit=`

The API looks up only the address owned by the authenticated customer. Client
latitude/longitude parameters are rejected; radius checks use the saved
address coordinates. A missing, invalid, or non-owned address is rejected.
The response preserves the existing shop fields and pagination and adds
`active`, `coverage_evaluated`, `serviceable`, `open`, `accepting_orders`,
`can_order_instantly`, and `distance_meters` to each returned shop.
`coverage_evaluated` distinguishes an actual coverage result from a legacy
response; `serviceable` is calculated from the address and configured coverage,
not from `accepting_orders`. `distance_meters` is `null` for postal-only
coverage or when shop coordinates are unavailable.

All active shops matching the search and city filters are returned with their
individual evaluation. Postal coverage requires an active exact postal-code
match; radius coverage uses MySQL spherical distance in meters; combined
coverage requires both. Shops without matching active coverage are marked
`serviceable: false`; accepting orders does not change this result.

Opening status is evaluated independently in both flag modes using the shop's
availability mode, temporary closures, holidays, and `shop_business_hours`.
For automatic availability with no usable hours row, `open` is `null` rather
than an assumed closed or open state. With coverage disabled, the public
unfiltered listing remains available and does not include coverage claims.

## Admin Shop and Shop Owner management

All `/api/admin/*` routes require an authenticated Admin account and the existing CSRF header on browser mutations.

| Method and path | Purpose |
| --- | --- |
| `GET /api/admin/shops?search=&status=&page=&limit=` | Paginated shops including assigned owner name, email and phone; search also matches owner contact fields. |
| `GET /api/admin/shops/:id` | Shop and assigned owner details. |
| `POST /api/admin/shops` | Create a shop and assign an eligible `shop_owner_id` in one transaction. |
| `PUT /api/admin/shops/:id` | Update the shop profile without changing its owner or status. |
| `PATCH /api/admin/shops/:id/owner` | Change the owner in a transaction after server-side eligibility validation. |
| `PATCH /api/admin/shops/:id/status` | Existing shop status action; uses the existing `pending`, `active`, `inactive`, and `blocked` values. |
| `GET /api/admin/shop-owners` | Paginated Shop Owner accounts with verification, approval and assigned-shop information. Supports `search`, `status`, `verification`, and `assignment` filters. |
| `GET /api/admin/shop-owners/eligible?search=&page=&limit=` | Active, email-verified Shop Owners eligible for assignment. |
| `GET /api/admin/shop-owners/:shopOwnerId` | Shop Owner account and assigned shop details. |
| `POST /api/admin/shop-owners` | Existing Shop Owner invitation creation. |
| `PATCH /api/admin/shop-owners/:shopOwnerId/approve` | Existing approval action; only verified owners awaiting approval can be activated. |
| `POST /api/admin/shop-owners/:shopOwnerId/resend-invitation` | Existing rate-limited resend action for pending, unverified owners. |

Shop creation/assignment accepts only active, email-verified accounts with the `shop_owner` role. The current Shop Owner API and UI support multiple shops per owner, so assignments are not artificially restricted to one shop. Owner invitation setup continues to use the role-specific password-setup flow; invitation tokens are short-lived and stored hashed, and verification alone does not activate the account. The existing `shops.shop_owner_id` relationship is reused; no migration is required.

## Shop Owner APIs

All `/api/owner/*` endpoints require the `qb_token` HTTP-only cookie and an active, email-verified `shop_owner` account. Browser state-changing requests must include `X-Requested-With: XMLHttpRequest`; the frontend interceptor adds this header. CORS still uses the configured `FRONTEND_URLS`/`FRONTEND_URL` allowlist.

Existing owner APIs remain under:

- `/api/owner/shops`: shop CRUD, availability, business hours, holidays, delivery slots.
- `/api/owner/products`: product CRUD, status/stock updates, paginated listing.
- `/api/owner/orders`: order listing, detail and allowed status transitions. Listing also accepts `search`, `dateFrom`, and `dateTo`.
- `/api/inventory/owner`: inventory summary, low/out-of-stock lists and stock adjustments.

New endpoints:

| Method and path | Purpose |
| --- | --- |
| `GET /api/owner/dashboard/summary` | Authenticated owner aggregate counts, completed revenue and stock summary across owned shops. |
| `GET /api/owner/reports?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD` | Owner-scoped order, sales trend, status and best-selling-product report. Dates are optional and inclusive. Revenue counts completed shop orders only. |
| `GET /api/owner/reports/export?date_from=...&date_to=...` | CSV export of the same owner-scoped report. Spreadsheet formula-like text is escaped. |
| `GET /api/owner/notifications` | Current order, stock and shop-status alerts derived from existing records. Recent order alerts cover seven days. |
| `POST /api/owner/products/upload-image` | Multipart fields: `shop_id` and `image`. Accepts JPEG, PNG or WebP up to 5 MB; verifies shop ownership, media signature and MIME type; response includes `data.image_url`. |
| `GET /uploads/products/:generated-file` | Public product-image delivery. Names are generated by the server; responses are marked `nosniff`. |

No database migration was added. Reports and notifications use existing `shops`, `shop_orders`, `shop_order_items`, and `products` data. Notifications are a live alert feed rather than a persistent read/unread inbox. Inventory movement history is not available in the existing schema or APIs and was not introduced; current stock adjustments continue through the existing owner-scoped endpoint.

## Delivery Partner completion

| Method and path | Purpose |
| --- | --- |
| `GET /api/delivery-boy/profile` | Authenticated partner's permitted profile and account verification details. |
| `PUT /api/delivery-boy/profile` | Update partner-controlled personal and vehicle fields only. Admin-controlled fields are rejected. |
| `PATCH /api/delivery-boy/orders/:orderId/reject` | Reject an assigned-but-not-yet-accepted order owned by the authenticated partner, release it and make the partner eligible again. |
| `GET /api/delivery-boy/history?page=&limit=&status=&date_from=&date_to=` | Paginated, partner-owned delivery history using existing assignment records. |
| `GET /api/delivery-boy-earnings/my/summary?date_from=&date_to=` | Overall earnings plus actual daily, 7-day and monthly totals. |
| `GET /api/delivery-boy-earnings/my/history?page=&limit=&date_from=&date_to=&payment_status=` | Paginated, filtered earnings history. |
| `GET /api/delivery-boy/notifications?page=&limit=` | Paginated partner assignment, delivery and payment alerts derived from existing records. |
| `GET /api/admin/delivery-boys/active-tracking` | Admin-only active partner/delivery/location view. |

Existing location updates remain `PUT /api/delivery-boy/location`. Updates require an active, verified and online partner. Normal updates accept optional `accuracy` and `timestamp` metadata; invalid or more than five-minute-old timestamp values are rejected. The operational stale threshold is two minutes for assignment and customer/Admin tracking. A partner is marked offline automatically when stale GPS data is encountered by assignment processing, and the partner must have a location less than two minutes old before going online.

Browser GPS can be inaccurate or falsified. The backend enforces coordinate ranges, freshness, finite nonnegative accuracy metadata, online ownership and update throttling. Low-accuracy readings are accepted, and the backend cannot cryptographically prove physical location. Anomaly detection should be extended with trusted device attestation or geofencing if stronger fraud prevention is required.

Location history is retained by `LOCATION_HISTORY_RETENTION_DAYS`, defaulting to 90 days (minimum 7, maximum 365). The scheduled cleanup preserves records associated with active deliveries and does not delete active delivery business records. Set the environment variable explicitly when policy requires a different retention period.

The assignment rejection migration is [20261223_delivery_partner_rejection.sql](database/migrations/20261223_delivery_partner_rejection.sql). It is required because the live `delivery_assignment_history.assignment_status` enum does not contain `rejected`. Run it manually against a backup/test database before deployment; it is not executed automatically.

## Product verification foundation

The product verification migration is [20261225_product_verification.sql](database/migrations/20261225_product_verification.sql). It creates separate verification state, immutable history and MySQL-backed queue tables. It is manual-only and must be applied against a backup/test database before deployment.

For customer marketplace verification protection, apply [20261225_z_customer_product_revision_guard.sql](database/migrations/20261225_z_customer_product_revision_guard.sql) after the product verification migration. It adds and backfills product revision-number and revision-hash mirrors used by customer queries. Both migrations are manual-only; do not deploy the Stage 2 application until both have been applied and verified in a test database.

Configure Groq using backend environment variables documented in [.env.example](.env.example). The default vision model is `qwen/qwen3.8-27b`. The queue worker uses `AI_PRODUCT_JOB_INTERVAL_SECONDS`, `AI_PRODUCT_JOB_LEASE_SECONDS`, and `AI_PRODUCT_JOB_MAX_ATTEMPTS`.

Automatic approval requires all mandatory checks to pass, an active/matching category, a clear and relevant image, consistent quantity, no duplicate risk, no model-declared blocking warning or serious uncertainty, and an AI score at or above `AI_AUTO_APPROVAL_THRESHOLD` (default `0.85`). The score is a policy score, not a calibrated probability. Ordinary warnings, informational uncertainties, and any model recommendation do not independently block approval. QuickBazaar prices use INR, so an absent currency marker is not a blocking issue; spelling issues in category labels remain data-quality warnings and do not change the stored category. All warnings and uncertainties remain in the AI result/history, along with the policy decision reason.

Clear, fixable image, category, description, or quantity issues can produce a persisted `CORRECTION_REQUESTED` decision when each finding has confidence at or above `AI_CORRECTION_CONFIDENCE_THRESHOLD` (default `0.85`) and no serious or ambiguous issue is present. Instructions are stored with that verification attempt and shown in the Shop Owner product workflow without exposing AI scores, model names, or analysis payloads. Low-confidence, suspicious, or unsupported mandatory-check failures remain in Admin review.

Verification state is separate from the existing `products.status` inventory/activation enum. Important product edits create a new revision and queue cycle. Stock-only inventory operations do not reverify products.

The authenticated Shop Owner `GET /api/owner/products` and `GET /api/owner/products/:productId` responses include owner-safe verification status, latest update time, AI reasons/warnings/suggestions, and correction or rejection instructions for that owner's product only. They do not return raw AI results, scores, model payloads, or internal failure messages. Important edits to a correction-requested product create a new revision and durable job through the existing product update transaction; stock-only edits do not. Admin-rejected products cannot be resubmitted through the owner update API, and owners have no approve, reject, or AI-retry endpoint.

## Admin product verification

The Admin verification APIs reuse the authenticated, Admin-authorized `/api/admin` router. The responsive standalone dashboard is available at `/admin/product-verification`.

| Method and path | Purpose |
| --- | --- |
| `GET /api/admin/product-verifications?queue=review\|failed\|history&status=&search=&page=&limit=` | Paginated review, terminal AI failure, or completed decision queue. History status filters accept `AUTO_APPROVED`, `ADMIN_APPROVED`, `ADMIN_REJECTED`, or `CORRECTION_REQUESTED`. |
| `GET /api/admin/product-verifications/:productId` | Current product and verification details, validated AI assessment, and full event history. |
| `POST /api/admin/product-verifications/:productId/approve` | Approve a current `NEEDS_ADMIN_REVIEW` revision; optional `{ "note": "..." }`. |
| `POST /api/admin/product-verifications/:productId/reject` | Reject a current review revision; requires `{ "reason": "..." }`. |
| `POST /api/admin/product-verifications/:productId/correction` | Request changes on a current review revision; requires `{ "instructions": "..." }`. |
| `POST /api/admin/product-verifications/:productId/retry` | Requeue a current terminal `AI_FAILED` revision; optional `{ "note": "..." }`. |

Decision and retry transactions lock the product and current verification records, compare the product revision mirrors, and append history without changing inventory status. Admin identity is taken from the authenticated request. The APIs use the Stage 1 and Stage 2 verification migrations above; no Stage 3 migration is required.

## Authentication hardening

- JWTs are signed and verified with HS256 explicitly.
- Authentication cookies are HTTP-only; production uses Secure cookies and defaults to `SameSite=None` for cross-site frontend deployments. Configure `COOKIE_SAME_SITE` and `COOKIE_SECURE` deliberately if deployment topology differs.
- Login, registration, password setup/reset, verification/resend and invitation actions are rate-limited.
- JSON request bodies are limited to 256 KB. Product image uploads have a separate 5 MB limit.
- Email verification consumes customer tokens only; Delivery Partner and Shop Owner invitations must use their own role-specific password-setup flows.
