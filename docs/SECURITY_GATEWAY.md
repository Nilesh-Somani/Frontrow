# Security Gateway, Username Availability & Defense-in-Depth Architecture

> **Security & Scalability Reference**  
> Platform: Frontrow (Online Event Booking and Management)  
> Scope: Gateway Request Filtering, Multi-Dimensional Rate Limiting (`RateLimitRecord`), HTTP-Only Cross-Site Cookies, `optionalAuth` Hydration, `ACCOUNT_SUSPENDED` Recovery Flow, Username Validation & Availability, and Horizontal Readiness.

---

## 1. Multi-Tier Defense-in-Depth Architecture

Securing an internet-facing application requires layered security boundaries. **Application-layer middleware alone cannot stop volumetric L3/L4 DDoS attacks** (such as SYN floods, UDP amplification, or multi-gigabit bandwidth saturation) because traffic reaching the Node.js process has already traversed the network interface and OS socket buffers.

Frontrow implements a multi-tier defense-in-depth architecture:

```mermaid
flowchart TD
    Client["Client / Browser / Potential Attackers"] --> Tier1["Tier 1: Edge CDN & Anycast DDoS Shield\n(Cloudflare / CloudFront / Fastly)"]
    Tier1 --> Tier2["Tier 2: Web Application Firewall (WAF)\n(OWASP Top 10, Geo-IP, Bot Mitigation, TLS Termination)"]
    Tier2 --> Tier3["Tier 3: Reverse Proxy & Load Balancer\n(Render Edge / NGINX / AWS ALB)"]
    Tier3 --> Tier4["Tier 4: Application Request Security Gateway\n(Express securityGateway.middleware.js)"]
    Tier4 --> Tier5["Tier 5: Auth, Cookies, RBAC & Controllers\n(cookies.js, auth/optionalAuth, 10-Domain RBAC)"]
    Tier5 --> Tier6["Tier 6: Database Tier with Strict Constraints\n(MongoDB, Unique Indexes, RateLimitRecord TTL)"]
```

### Layer Responsibilities

| Layer | Component | Threats Mitigated |
| :--- | :--- | :--- |
| **Tier 1: Edge & CDN** | Cloudflare / CloudFront | Volumetric L3/L4 DDoS, anycast traffic distribution, static asset caching. |
| **Tier 2: WAF** | Cloudflare WAF / AWS WAF | Bot management, OWASP Top 10 signature matching, IP reputation blocking. |
| **Tier 3: Reverse Proxy & LB** | Render Proxy / NGINX / ALB | SSL/TLS termination, slowloris defense, load balancing, `X-Forwarded-For` propagation. |
| **Tier 4: Security Gateway** | `securityGateway.middleware.js` | L7 API abuse, multi-dimensional rate limiting, credential stuffing, prototype pollution, pagination/payload clamping, automated scan blocking. |
| **Tier 5: Auth & Application Core** | `cookies.js`, `auth.middleware.js`, `optionalAuth.middleware.js`, Controllers | HTTP-only cookie sessions, 10-domain RBAC, `ACCOUNT_SUSPENDED` isolation & recovery tokens, schema validation. |
| **Tier 6: Database Tier** | MongoDB | Unique B-tree & partial indexes, atomic operations, E11000 duplicate key handling, TTL auto-expiration (`RateLimitRecord`). |

---

## 2. Request Security Gateway Architecture

The application security gateway is mounted in [`server/src/app.js`](../server/src/app.js) prior to all `/api/*` routes.

### Key Gateway Capabilities

1. **Proxy Trust & Real IP Identification (`parseTrustProxy`):**
   - `server/src/app.js` parses `process.env.TRUST_PROXY` via `parseTrustProxy(val)` supporting booleans (`"true"` / `"false"`), hop counts (`"1"`, default `1`), or custom proxy strings.
   - `getClientIp(req)` extracts `req.ip || req.connection?.remoteAddress` and strips IPv4-mapped IPv6 prefixes (`::ffff:`).

2. **Distributed & Horizontally Scalable Rate Limiting (`RateLimitRecord`):**
   - Backed by the inline Mongoose `RateLimitRecord` schema (`key` unique string, `hits`, `blockedUntil`, `expireAt` with `{ expireAfterSeconds: 0 }` TTL index) in `server/src/middleware/securityGateway.middleware.js`.
   - Uses atomic `findOneAndUpdate` (`$inc: { hits: 1 }`, `$setOnInsert: { expireAt }`) so multiple stateless Node instances share rate-limit state.
   - Gracefully falls back to `MemoryRateLimitStore` if MongoDB is temporarily disconnected or during offline unit tests.

3. **Multi-Dimensional Rate Limiting:**
   - Computes keys across distinct dimensions:
     - **Client IP:** `req.ip`
     - **Authenticated Account / Token:** `req.user?._id` or `sha256(token).slice(0, 16)`
     - **Active Session:** `req.body?.sessionId || req.headers["x-session-id"]`
     - **Target Account Hash:** `sha256(identifier.trim().toLowerCase()).slice(0, 16)` to stop distributed password spraying across rotating IPs.

4. **Risk-Tiered Quotas (Actual Configured Limits):**

   | Limiter / Endpoint | Window | Max Hits | Block Duration | Key Dimension |
   | :--- | :--- | :--- | :--- | :--- |
   | **`loginRateLimiter`** (`/api/auth/login`, `/api/auth/suspension-appeal`, OAuth & Passkey auth) | 1 min (IP) / 5 min (Target) | 10 per IP / 15 per target hash | 60s / 300s | IP + `sha256(identifier)` |
   | **`registerRateLimiter`** (`/api/auth/register`) | 15 mins | 10 | 15 mins | IP |
   | **`usernameAvailabilityLimiter`** (`/api/auth/check-availability`, `/check-username`) | 1 min | 40 | 1 min | IP |
   | **`twoFactorRateLimiter`** (`/api/auth/verify-2fa`, `/api/users/security/2fa/verify`) | 5 mins | 5 | 5 mins | `sessionId` or IP |
   | **`passwordUpdateLimiter`** (`/api/users/password`) | 15 mins | 5 | 15 mins | `req.user._id` or IP |
   | **`uploadRateLimiter`** (`/api/upload/image`) | 10 mins | 15 | 10 mins | `req.user._id` or IP |
   | **`paymentRateLimiter`** (`/api/payments/create-order`, `/api/payments/verify`) | 1 min | 20 | 1 min | `req.user._id` or IP |
   | **`reportsRateLimiter`** (`/api/analytics`) | 1 min | 20 | 1 min | `req.user._id` or IP |
   | **`adminRateLimiter`** (`/api/admin/*`) | 1 min | 100 | 1 min | `req.user._id` or IP |
   | **`generalApiLimiter`** (`/api/*`) | 1 min | 180 (public) / 300 (authenticated) | 1 min | IP / `user._id` / `tok` hash |
   | **`abusiveScanningDetector`** (Global probes) | 5 mins | 10 | 10 mins | IP |

5. **Abuse Detection & Progressive Blocking:**
   - `abusiveScanningDetector` inspects `req.originalUrl || req.url` for traversal/probe signatures (`../`, `..\`, `.env`, `wp-admin`, `phpmyadmin`, `.git`, `eval(`, `<script`, `select...from`, `union...select`).
   - Ordinary validation errors never trigger abuse blocks; repeated probe requests trigger a 10-minute `429` quarantine.

6. **Prototype Pollution Protection:**
   - `prototypePollutionGuard` recursively checks own properties (up to depth 8) of `req.body`, `req.query`, and `req.params` for `__proto__`, `constructor`, and `prototype`, rejecting malicious payloads with HTTP `400`.

7. **Resource Bounds & Payload Clamping:**
   - `resourceBoundGuard` clamps `req.query.limit` to `<= 100` (defaulting invalid/non-positive values to `20`) and `req.query.page` to `>= 1`.
   - `express.json({ limit: "1mb" })` and `express.urlencoded({ extended: true, limit: "1mb" })` cap request body sizes (while `/api/payments/webhook` uses `express.raw({ type: "application/json" })` prior to JSON parsing for cryptographic webhook verification).

8. **Standardized HTTP 429 & `Retry-After` Responses:**
   - Headers set: `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (Unix seconds).
   - JSON body returned on block:
     ```json
     {
       "statusCode": 429,
       "success": false,
       "message": "Too many requests. Please try again in approximately 60 seconds.",
       "retryAfter": 60
     }
     ```
   - `client/src/api/axios.js` intercepts `429` responses using `Retry-After` / `retryAfter` to display user-friendly retry messages.

---

## 3. Cookie Transport, `optionalAuth` & `ACCOUNT_SUSPENDED` Recovery

### 3.1 HTTP-Only & Cross-Site Auth Cookies (`server/src/utils/cookies.js`)
- **Cookie Name:** `eh_auth_token` (7-day `maxAge`).
- **Token Extraction Order (`extractTokenFromRequest`):**
  1. `Authorization: Bearer <token>` header
  2. `?token=<jwt>` query parameter (used by browser `EventSource` SSE connections)
  3. Cookie header (`eh_auth_token` or legacy `authToken`)
- **Environment-Driven Cookie Flags (`getAuthCookieOptions`):**
  - `httpOnly: true` (inaccessible to client JavaScript)
  - `isCrossSite = process.env.CROSS_SITE_COOKIES === "true" || (isProduction && process.env.SERVE_CLIENT !== "true")`
  - `sameSite`: `"none"` when `isCrossSite` is true (e.g., Render Split Static Site + API service), `"lax"` for local/same-origin (`SERVE_CLIENT=true` Docker)
  - `secure`: `true` when `isProduction || isCrossSite`

### 3.2 Optional Auth Real-User Hydration (`server/src/middleware/optionalAuth.middleware.js`)
- Public and mixed-visibility routes (`/api/events`, `/api/users/profile/:identifier`, `/api/categories`, `/api/notifications/newsletter/*`, review eligibility, waitlist status) use `optionalAuth`.
- `optionalAuth` verifies the JWT if present, **explicitly ignores `scanner` tokens** (`accountType === "scanner"` / `role === "scanner"`), loads the `User` without `password`, validates that `security.accountDeleted` is false and the session in `user.sessions` is neither revoked nor expired, and attaches `req.user` and `req.sessionId`. Invalid/missing tokens silently proceed as guest requests.

### 3.3 `ACCOUNT_SUSPENDED` Isolation & Recovery Appeal Flow
- When a suspended user (`security.accountDeleted === true`) attempts password login, 2FA login, Passkey authentication, or Google OAuth sign-in—or accesses a `protect`-ed route—access is blocked with HTTP `403` and `code: "ACCOUNT_SUSPENDED"`.
- Sign-in flows return `createSuspensionPayload(user)` containing a short-lived signed **`recoveryToken`** (JWT with `{ id, purpose: "suspension_appeal" }`, `2h` expiry), `reason`, `suspendedAt`, `appealStatus`, and `adminNote`.
- The suspended user can inspect status via `GET /api/auth/suspension-status` and submit an appeal (10–1000 characters) via `POST /api/auth/suspension-appeal`, which notifies active admins / Head Admin.
- Administrators review pending appeals via `GET /api/admin/suspension-appeals` and approve (restoring the account) or reject via `PATCH /api/admin/users/:id/appeal`.

---

## 4. Canonical Username Validation & Availability Architecture

Username validation is shared identically between backend (`server/src/utils/usernameValidation.js`) and frontend (`client/src/utils/usernameValidation.js`):
- **Length & Format:** 3–30 characters; lowercase ASCII letters (`a-z`), digits (`0-9`), and non-consecutive `-` or `_`; must start and end with an alphanumeric character; non-ASCII/homoglyphs rejected; normalized via `trim().toLowerCase()`.
- **Reserved Names:** Over 60 system roles, route namespaces, and API prefixes (`admin`, `headadmin`, `events`, `dashboard`, `api`, `auth`, `verify-ticket`, etc.) are blocked.
- **Enumeration Defense (`GET /api/auth/check-availability` & `/api/auth/check-username`):** Validates format locally before issuing a lean `User.exists({ userId: validation.normalized })` index check under `usernameAvailabilityLimiter` (40 checks/min per IP).
- **Race-Condition Safety:** `User` enforces a unique index on `userId` and catches MongoDB `11000` duplicate key errors in `auth.controller.js` / `user.controller.js` returning HTTP `409 Conflict`.

---

## 5. Scalability, Load Balancing & Zero-Downtime Readiness

- **Stateless Application Tier:** Rate-limit records (`RateLimitRecord`), active sessions (`User.sessions`), permissions (`RolePermission` / `User.permissions`), and settings (`PlatformSettings`) live in MongoDB or signed JWTs.
- **Health Check Endpoints:** `GET /health`, `GET /healthz`, and `GET /api/health` verify `mongoose.connection.readyState === 1`, returning `200 OK` (`{ status: "ok", database: "connected", uptime, timestamp }`) or `503 Service Unavailable` (`{ status: "degraded", database: "disconnected", ... }`) with zero secret exposure.
- **Graceful Shutdown:** `server/src/server.js` handles `SIGTERM` and `SIGINT` by stopping the log cleanup scheduler, closing HTTP listeners, closing MongoDB, and enforcing a 10-second timeout guard.
