# Security Policy

## Supported Versions

Security fixes are applied to the active `main` branch (`v1.0.0`) of **Frontrow**.

| Version / Branch | Supported |
| :--- | :--- |
| `main` (`1.0.0`) | Yes |
| Older commits / forks | No |

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Report vulnerabilities privately via **GitHub Security Advisories**:

- **GitHub Security Advisory:** [https://github.com/Nilesh-Somani/Frontrow/security/advisories/new](https://github.com/Nilesh-Somani/Frontrow/security/advisories/new)

When submitting a report, please include:
1. A clear description of the vulnerability and affected endpoint, file, or component.
2. Step-by-step reproduction instructions or a minimal proof of concept.
3. Potential security impact (e.g., authentication bypass, RBAC escalation, payment manipulation, data exposure).
4. Any suggested remediation, if known.

You can expect an initial acknowledgment within **48 hours** and status updates as the report is triaged, patched, and verified.

---

## Implemented Security Controls

Frontrow enforces layered security controls across the Express API gateway, authentication/session layer, cryptography helpers, payment verification, and database tier (see [docs/SECURITY_GATEWAY.md](docs/SECURITY_GATEWAY.md) for architectural diagrams):

### 1. HTTP Transport, Proxy & CORS Hardening (`server/src/app.js`)
- **Proxy Trust:** Configures Express `trust proxy` via `parseTrustProxy(process.env.TRUST_PROXY)` (default `1`) for accurate client IP resolution behind reverse proxies.
- **Origin-Allowlisted CORS:** Restricts credentialed cross-origin requests (`credentials: true`) to configured `FRONTEND_URL`, `CLIENT_URL`, and `RENDER_EXTERNAL_URL` origins in production (`403` rejection for disallowed origins), allowing `localhost:5173` / `127.0.0.1:5173` only outside production.
- **Bounded Request Payloads:** Caps JSON and URL-encoded bodies at `1mb` (`express.json({ limit: "1mb" })`, `express.urlencoded({ extended: true, limit: "1mb" })`), while mounting `express.raw({ type: "application/json" })` ahead of JSON parsing on `/api/payments/webhook` for exact webhook signature verification.

### 2. Request Security Gateway (`server/src/middleware/securityGateway.middleware.js`)
- **Distributed Rate Limiting (`RateLimitRecord`):** Uses a MongoDB TTL-backed `RateLimitRecord` collection (`expireAfterSeconds: 0` index) with atomic `findOneAndUpdate` counters and an automatic `MemoryRateLimitStore` fallback.
- **Multi-Dimensional & Risk-Tiered Quotas:** Returns HTTP `429` with standard `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset` headers across:
  - `loginRateLimiter`: `10` req/min per IP and `15` req/5 min per SHA-256 hash of the target `identifier`.
  - `registerRateLimiter`: `10` req/15 min per IP.
  - `usernameAvailabilityLimiter`: `40` req/min per IP.
  - `twoFactorRateLimiter`: `5` req/5 min per `sessionId` or IP.
  - `passwordUpdateLimiter`: `5` req/15 min per user or IP.
  - `uploadRateLimiter`: `15` req/10 min per user or IP.
  - `paymentRateLimiter`: `20` req/min per user or IP.
  - `reportsRateLimiter`: `20` req/min per user or IP.
  - `adminRateLimiter`: `100` req/min per admin user or IP.
  - `generalApiLimiter`: `180` req/min (unauthenticated IP) / `300` req/min (authenticated user or token SHA-256 hash).
- **Prototype Pollution Guard:** `prototypePollutionGuard` recursively inspects `req.body`, `req.query`, and `req.params` (up to depth 8) and rejects `__proto__`, `constructor`, and `prototype` keys with HTTP `400`.
- **Resource Bounds & Scan Detection:** `resourceBoundGuard` clamps pagination (`limit` capped at `100`, `page >= 1`), and `abusiveScanningDetector` blocks path-traversal and probe signatures (`../`, `.env`, `wp-admin`, `phpmyadmin`, `.git`, `eval(`, `<script`, SQLi patterns) with progressive `10`-minute quarantines after repeated hits.

### 3. Authentication, Sessions, 2FA, OAuth & WebAuthn Passkeys
- **Password & Secret Hygiene:** Passwords are hashed with `bcryptjs`; `security.passwordHistory` prevents reusing the last 3 passwords (`server/src/controllers/user.controller.js`). Sensitive fields (`password`, `security.twoFactorSecret`, `security.passwordHistory`, `security.currentChallenge`) are excluded from client responses. Production startup enforces `JWT_SECRET` length `>= 16` (`server/src/config/env.js`).
- **HTTP-Only Cookies & Per-Device Session Revocation:** Issues JWTs via `eh_auth_token` HTTP-only cookies (`SameSite=None; Secure` when `CROSS_SITE_COOKIES=true` or split production, `SameSite=Lax` otherwise; see `server/src/utils/cookies.js`) and Bearer/`x-session-id` headers (tokens are never stored in `localStorage`). Active sessions store SHA-256 `tokenHash` values in MongoDB and can be individually or bulk-revoked, enforced on every request in `protect` (`server/src/middleware/auth.middleware.js`).
- **TOTP 2FA & WebAuthn Passkeys:** Supports RFC 6238 TOTP (`server/src/utils/totp.js`) with `5m` challenge tokens (`auth.controller.js`) and FIDO2/WebAuthn Passkeys via `@simplewebauthn/server` (`passkey.controller.js`) with RP ID/origin validation, challenge verification, and signature counter tracking.
- **Google OAuth & Email OTP Verification:** `oauth.controller.js` enforces timing-safe (`crypto.timingSafeEqual`) SHA-256 OTP verification for account-linking flows and nonces against replay.
- **Suspended Account Isolation:** Suspended accounts (`security.accountDeleted`) are rejected with HTTP `403` (`ACCOUNT_SUSPENDED`) across `protect`, password, 2FA, OAuth, and passkey logins, receiving only a `2h` scoped `recoveryToken` (`purpose: "suspension_appeal"`) for status/appeal submission.

### 4. Authenticated Encryption (AES-256-GCM)
- **Tamper-Resistant QR Passes (`server/src/utils/ticketCrypto.js`):** Ticket payloads (`EH1.<iv>.<tag>.<ct>`) are encrypted and authenticated with AES-256-GCM (12-byte random IV, 16-byte auth tag, AAD `"eventhub-ticket-v1"`, SHA-256 key derived from `TICKET_QR_SECRET` or `JWT_SECRET`).
- **Billing & Payout Reveal Encryption (`server/src/utils/billingCrypto.js`):** Sensitive reveal details (`EB1.<iv>.<tag>.<ct>`) use AES-256-GCM (AAD `"eventhub-billing-v1"`, SHA-256 key derived from `BILLING_SECRET` or `JWT_SECRET`), paired with Luhn card validation and country-aware postal verification.

### 5. 10-Domain RBAC & Gate Scanner Isolation (`server/src/config/permissions.js`, `server/src/middleware/auth.middleware.js`)
- Enforces granular permissions across 10 domains (`events`, `categories`, `bookings`, `users`, `organizers`, `notifications`, `settings`, `analytics`, `permissions`, `logging`).
- Pending organizers receive restricted `PENDING_ORGANIZER_PERMISSIONS` until admin approval; admin accounts can only be created by the singleton `headAdmin`.
- Gate scanner staff (`ScannerAccess`) authenticate into an isolated `scanner` principal scoped solely to `{ ticket_verify: true }` and their assigned organizer or single event, automatically invalidated if revoked, expired, or if the parent organizer is suspended.

### 6. Payment Integrity & Atomic Fulfillment (`server/src/controllers/payment.controller.js`)
- **Gateway Signature & Session Verification:** Verifies Razorpay checkouts via HMAC-SHA256 (`order_id|payment_id`), Stripe checkouts via `retrieveStripeCheckoutSession` (`payment_status === "paid"`), and `/api/payments/webhook` via raw-body HMAC-SHA256 + `crypto.timingSafeEqual` against `RAZORPAY_WEBHOOK_SECRET`.
- **Production & Redirect Guards:** Rejects mock order/session IDs (`order_mock_`, `cs_mock_`) when `NODE_ENV=production`, validates Stripe redirect URLs (`validateRedirectUrl`) against allowed frontend origins, blocks organizers (`403`) from booking their own events, and uses atomic `BookingIntent` claiming + conditional `$inc`/`$lte` inventory reservation to prevent overselling or double fulfillment.

### 7. Auditability, Log Redaction & Test DB Isolation
- Writes immutable `AuditLog` entries (`server/src/middleware/audit.middleware.js`) and sanitized `ErrorLog` telemetry (`server/src/utils/logError.js`) with `isMarked` preservation during log retention cleanup.
- `server/src/config/db.js` guards automated test runs to isolated test databases (`eventdb_test` / `MONGO_URI_TEST`) and aborts execution if pointed at a non-test database.
