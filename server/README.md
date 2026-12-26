# Frontrow Server

The backend REST API, real-time notification/signaling gateway, and ticketing engine for **Frontrow**, built with **Node.js (ES Modules)**, **Express**, and **MongoDB (Mongoose)**.

## Live Deployment

- **Live API Base URL (Render Web Service):** [https://frontrow-api-rzjj.onrender.com](https://frontrow-api-rzjj.onrender.com)
- **Live Health Check:** [https://frontrow-api-rzjj.onrender.com/api/health](https://frontrow-api-rzjj.onrender.com/api/health)
- **Connected Frontend App:** [https://frontrow-web-ti7x.onrender.com](https://frontrow-web-ti7x.onrender.com)

> *Note: Render Free Web Services spin down after 15 minutes of inactivity; expect ~30–50s cold start on the initial request after idle periods.*

---

## Core Capabilities

- **Entry & Lifecycle (`src/server.js` & `src/app.js`):** Connects to MongoDB, initializes the Head Admin (`initHeadAdmin`) and default categories (`initCategories`), runs log cleanup scheduling, and handles `SIGTERM`/`SIGINT` graceful shutdown.
- **Security Gateway (`src/middleware/securityGateway.middleware.js`):** Distributed rate limiting backed by a MongoDB TTL collection (with in-memory fallback), tiered endpoint limiters (auth, 2FA, username checks, password updates, payments, admin, general API), abusive scanning detection, prototype pollution guards, and payload/query resource bounds.
- **Authentication & Sessions (`src/controllers/auth.controller.js`, `oauth.controller.js`, `passkey.controller.js`):**
  - Dual delivery of signed JWTs in JSON responses and HTTP-only cookies (`eh_auth_token`).
  - Deduplicated per-device active session tracking with heartbeats and individual/bulk session revocation (`/api/users/sessions*`).
  - TOTP 2FA enrollment and login verification (`/api/users/security/2fa/*`, `/api/auth/verify-2fa`).
  - WebAuthn Passkeys via `@simplewebauthn/server` (`/api/auth/passkey/*`, `/api/users/security/passkeys/*`).
  - Google OAuth 2.0 sign-in, linking, and OTP verification (`/api/auth/oauth/*`).
  - Account suspension payloads with `recoveryToken` and appeal submission/review (`/api/auth/suspension-status`, `/api/auth/suspension-appeal`, `/api/admin/users/:id/appeal`).
- **Granular RBAC & Scoped Scanner Accounts:**
  - Roles: `user` (shared role permissions), `organizer` (per-account permissions), `admin` (Head Admin-created with per-account permissions), and `headAdmin` (singleton supreme authority).
  - Scoped gate staff credentials (`ScannerAccess` model via `/api/scanners`) that authenticate for ticket verification without inflating `User` counts.
- **Payments (`src/config/razorpay.js`, `src/config/stripe.js`, `src/controllers/payment.controller.js`):** Simultaneous Test and Live mode support for **Razorpay** (including HMAC SHA-256 webhook verification with raw body parsing on `/api/payments/webhook`) and **Stripe** Checkout sessions.
- **QR Passes & PDF Generation (`src/utils/ticketCrypto.js`, `src/utils/generateTicketPdf.js`):** Encrypted QR payloads (`TICKET_QR_SECRET`) rendered into branded Puppeteer PDF tickets (`src/templates/ticket.html`) with an automatic `.html` ticket fallback when Chromium is not installed.
- **Real-Time SSE & WebRTC Signaling (`src/routes/notification.routes.js`):** Persistent Server-Sent Events stream at `/api/notifications/stream` and peer signaling endpoints at `/api/notifications/signal` and `/api/notifications/webrtc-signal`.

---

## Health & API Endpoints

- **Health / Readiness Checks:** `GET /api/health`, `GET /health`, and `GET /healthz` (returns HTTP `200` with `status: "ok"` when MongoDB is connected, or `503` with `status: "degraded"` when disconnected).
- **API Route Mounts (`/api/*`):** `/api/auth`, `/api/users`, `/api/events`, `/api/upload`, `/api/event-draft`, `/api/venues`, `/api/categories`, `/api/payments`, `/api/bookings`, `/api/analytics`, `/api/admin`, `/api/notifications`, `/api/errors`, `/api/currency`, `/api/translations`, `/api/scanners`.

---

## Scripts

Run inside `server/` (or from root with `--prefix server`):

| Command | Description |
| :--- | :--- |
| `npm start` | Start production server (`node src/server.js`) |
| `npm run dev` | Start development server with `nodemon src/server.js` |
| `npm test` | Run backend tests sequentially (`node --test --test-concurrency=1 tests/**/*.test.js`) |
| `npm run db:seed` | Seed sample test data (`node scripts/seedTestData.js`) |
| `npm run db:seed:showcase` | Reset non-admin data and seed Cloudinary showcase dataset (`node scripts/seedShowcaseData.js --confirm-reset`) |
| `npm run db:reset` | Reset database state (`node scripts/dbReset.js`) |

---

## Environment Variables (`server/.env`)

Copy `server/.env.example` to `server/.env`:

- **Server & Proxy:** `PORT` (default `5000`), `NODE_ENV`, `TRUST_PROXY` (default `1`), `SERVE_CLIENT`, `CROSS_SITE_COOKIES`
- **Database & Secrets:** `MONGO_URI`, `JWT_SECRET` (required >= 16 chars in production), `JWT_EXPIRES_IN`, `TICKET_QR_SECRET`, `BILLING_SECRET`
- **CORS Origins:** `FRONTEND_URL`, `CLIENT_URL` (comma-separated)
- **Media:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **Payments:** `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_TEST_*`, `RAZORPAY_LIVE_*`, `RAZORPAY_WEBHOOK_SECRET`, `STRIPE_MODE`, `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_TEST_*`, `STRIPE_LIVE_*`, `ORGANIZER_REGISTRATION_FEE`
- **Email (HTTPS APIs for Render Free Tier + SMTP Fallback):**
  - **HTTPS Port-443 Providers (Recommended for Render Free Tier):** `SENDGRID_API_KEY`, `BREVO_API_KEY`, `RESEND_API_KEY`, and `EMAIL_FROM` — Render Free Web Services block outbound SMTP ports (`25`, `465`, `587`), so `src/utils/sendEmail.js` supports HTTPS API delivery over port `443`.
  - **SMTP (Local Dev & Render Paid Tiers):** `SMTP_HOST`, `SMTP_PORT` (`587`), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
- **Head Admin Seed:** `HEAD_ADMIN_EMAIL`, `HEAD_ADMIN_PASSWORD` (required in production), `HEAD_ADMIN_USER_ID`
- **OAuth & WebAuthn:** `OAUTH_CALLBACK_BASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_ORIGIN`, `WEBAUTHN_RP_NAME`
- **Optional Integrations:** `GOOGLE_GEOCODING_API_KEY`, `LIBRETRANSLATE_URL`, `LIBRETRANSLATE_API_KEY`, `PUPPETEER_EXECUTABLE_PATH`, `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD`

---

## Deployment: Render Native Node vs. Docker

1. **Render Native Node Service (`render.yaml` Split Deployment):**
   - Live API URL: [`https://frontrow-api-rzjj.onrender.com`](https://frontrow-api-rzjj.onrender.com) (health check [`/api/health`](https://frontrow-api-rzjj.onrender.com/api/health)).
   - Runs in `server/` (`npm install` -> `npm start`) with health check `/api/health`.
   - Sets `SERVE_CLIENT=false`, `CROSS_SITE_COOKIES=true` (so auth cookies work across [`https://frontrow-web-ti7x.onrender.com`](https://frontrow-web-ti7x.onrender.com) and the API domain), and `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` to avoid Chromium build failures on Render Free Tier (ticket downloads automatically use the `.html` fallback).
   - **Render Free Tier Email:** Because Render Free Web Services block outbound SMTP ports `25`, `465`, and `587`, configure `SENDGRID_API_KEY`, `BREVO_API_KEY`, or `RESEND_API_KEY` together with `EMAIL_FROM` so emails deliver over HTTPS (`443`). Reserve `SMTP_*` for local development or Render Paid tiers.
2. **Single-Container Docker (`../Dockerfile`):**
   - Installs system Chromium (`PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium`) for full PDF ticket generation, builds `client/dist`, and runs `npm start --prefix server` with `SERVE_CLIENT=true`.
   - Set `CROSS_SITE_COOKIES=false` for same-origin cookie handling.
