# Development & Production Setup Guide

This guide provides end-to-end instructions for setting up, running, testing, and deploying the **Online Event Booking and Management Platform (Frontrow)** in local development and production environments (including Render Free Tier).

---

## 1. Prerequisites

Before installing, ensure your environment meets the following requirements:
- **Node.js:** v18.0.0 or higher (Node 20 used in `Dockerfile`, v20+ LTS recommended)
- **Package Manager:** npm (v9+)
- **Database:** MongoDB Community Server (v6.0+) or MongoDB Atlas cluster
- **Operating System:** Windows, macOS, or Linux
- **Optional Third-Party Services:**
  - **Cloudinary:** Event banners, gallery images, and avatar storage (local `/uploads` fallback works in dev)
  - **Razorpay & Stripe:** Payment gateways (Test/Live modes; dev mock fallback works when unconfigured)
  - **Google OAuth 2.0:** Social sign-in and account linking
  - **Email Delivery:**
    - **Production / Render Free Tier (HTTPS Port 443):** SendGrid, Brevo, or Resend API (`SENDGRID_API_KEY`, `BREVO_API_KEY`, or `RESEND_API_KEY` + `EMAIL_FROM`) — required on Render Free Web Services because outbound SMTP ports `25`/`465`/`587` are blocked.
    - **Local Dev / Render Paid Tiers (SMTP):** Gmail, Mailtrap, or any standard SMTP server (`SMTP_*`).
  - **Google Geocoding / LibreTranslate:** Optional address geocoding and self-hosted translation endpoint

---

## 2. Repository Architecture

```text
Frontrow/
├── client/              # React 19 Frontend (Vite Rolldown + React Router v6)
├── server/              # Node.js ESM + Express Backend
├── docs/                # Architecture, API, Database, Security, Testing & Wireframe Docs
├── Dockerfile           # Single-container production image (Chromium + SERVE_CLIENT=true)
├── render.yaml          # Render Blueprint (Split: Static Site + Node API)
├── package.json         # Root workspace scripts
└── README.md            # Primary repository entry point
```

---

## 3. Environment Configuration

### 3.1 Backend Environment (`server/.env`)
Create `server/.env` from [`server/.env.example`](../server/.env.example):

```env
# Server Configuration
PORT=5000
NODE_ENV=development
TRUST_PROXY=1
SERVE_CLIENT=false
CROSS_SITE_COOKIES=false

# Database Connection (MongoDB)
MONGO_URI=mongodb://127.0.0.1:27017/eventdb

# Authentication Security (Required >= 16 chars in production)
JWT_SECRET=your_jwt_secret_key_change_in_production
JWT_EXPIRES_IN=7d

# Ticket QR & Billing Encryption Secrets (Falls back to JWT_SECRET if omitted)
TICKET_QR_SECRET=your_ticket_qr_secret_change_in_production
BILLING_SECRET=your_billing_secret_change_in_production

# Frontend CORS Origins (comma-separated for multiple domains)
FRONTEND_URL=http://localhost:5173
CLIENT_URL=http://localhost:5173

# Cloudinary Storage Configuration (also supports legacy CLOUDINARY_NAME)
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# Razorpay Payment Gateway (Supports simultaneous Test and Live modes)
RAZORPAY_MODE=test
RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
RAZORPAY_TEST_KEY_ID=rzp_test_your_test_key_id
RAZORPAY_TEST_KEY_SECRET=your_test_key_secret
RAZORPAY_LIVE_KEY_ID=rzp_live_your_live_key_id
RAZORPAY_LIVE_KEY_SECRET=your_live_key_secret
RAZORPAY_WEBHOOK_SECRET=your_razorpay_webhook_secret

# Stripe Payment Gateway (Supports simultaneous Test and Live modes)
STRIPE_MODE=test
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key
STRIPE_TEST_SECRET_KEY=sk_test_your_stripe_test_secret_key
STRIPE_TEST_PUBLISHABLE_KEY=pk_test_your_stripe_test_publishable_key
STRIPE_LIVE_SECRET_KEY=sk_live_your_stripe_live_secret_key
STRIPE_LIVE_PUBLISHABLE_KEY=pk_live_your_stripe_live_publishable_key

# Organizer Application Fee (in INR)
ORGANIZER_REGISTRATION_FEE=499

# Email Dispatcher — HTTPS Port-443 APIs (Required on Render Free Tier)
# Render Free Web Services block outbound SMTP ports (25, 465, 587).
# Configure any one HTTPS provider below + EMAIL_FROM for production free-tier email:
SENDGRID_API_KEY=
BREVO_API_KEY=
RESEND_API_KEY=
EMAIL_FROM=Frontrow <no-reply@frontrow.app>

# Email Dispatcher — SMTP / Nodemailer (Local Dev & Render Paid Tiers)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@domain.com
SMTP_PASS=your_app_specific_password
SMTP_FROM=Frontrow <no-reply@frontrow.app>

# Initial Head Admin Configuration (HEAD_ADMIN_PASSWORD required in production)
HEAD_ADMIN_EMAIL=headadmin@frontrow.com
HEAD_ADMIN_PASSWORD=HeadAdmin@12345
HEAD_ADMIN_USER_ID=headadmin

# OAuth 2.0 Providers (Google)
OAUTH_CALLBACK_BASE_URL=http://localhost:5000
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# WebAuthn / Passkey Configuration
WEBAUTHN_RP_ID=localhost
WEBAUTHN_RP_ORIGIN=http://localhost:5173
WEBAUTHN_RP_NAME=Frontrow

# Geocoding & Translation (Optional)
GOOGLE_GEOCODING_API_KEY=
LIBRETRANSLATE_URL=
LIBRETRANSLATE_API_KEY=
```

### 3.2 Frontend Environment (`client/.env`)
Create `client/.env` from [`client/.env.example`](../client/.env.example):

```env
# Backend API Server Origin (base URL without /api; axios.js also strips trailing /api if included)
# Leave unset in production for same-origin deployments (defaults to window.location.origin).
VITE_API_URL=http://localhost:5000

# Razorpay Client Public Key
VITE_RAZORPAY_KEY_ID=rzp_test_placeholder_key
```

---

## 4. Local Installation & Setup

### Step 1: Clone the Repository
```bash
git clone https://github.com/Nilesh-Somani/Frontrow.git
cd Frontrow
```

### Step 2: Install Dependencies
Install root, server, and client workspace dependencies:

```bash
npm install
```

Or install workspaces individually:
```bash
npm install --prefix server
npm install --prefix client
```

### Step 3: Database Initialization & Optional Seeding
On server startup (`server/src/server.js`), Frontrow automatically connects to `MONGO_URI`, creates/verifies the singleton Head Admin (`initHeadAdmin`), and seeds default single-type categories (`initCategories`) non-destructively.

Optional utility commands:
```bash
# Seed sample test dataset
npm run db:seed --prefix server

# Seed full Cloudinary showcase dataset (wipes non-headAdmin/settings collections, syncs README demo credentials)
npm run db:seed:showcase --prefix server -- --confirm-reset

# Explicit destructive reset (development/test only, requires confirmation flag)
npm run db:reset --prefix server -- --confirm-destructive-reset
```

---

## 5. Running the Application

### Method A: Running Concurrently (Recommended)
From the project root:
```bash
npm run dev
```

### Method B: Running Services Separately

**Terminal 1 (Backend Server):**
```bash
npm run dev --prefix server
```
*Server starts at `http://localhost:5000` (Health checks at `/health`, `/healthz`, and `/api/health`).*

**Terminal 2 (Frontend Client):**
```bash
npm run dev --prefix client
```
*Client starts at `http://localhost:5173`.*

---

## 6. Running Automated Tests & Code Quality

Both workspaces use Node.js's built-in test runner (`node:test` and `node:assert/strict`).

### 6.1 Backend Automated Tests
Runs sequentially (`node --test --test-concurrency=1 tests/**/*.test.js`) against an isolated test database (`eventdb_test` / `MONGO_URI_TEST`):
```bash
npm test --prefix server
```
*Expected output: `129` passing tests across 29 test files (`fail 0`).*

### 6.2 Frontend Automated Tests
Runs `node --test tests/**/*.test.js`:
```bash
npm test --prefix client
```
*Expected output: `129` passing tests across 26 test files (`fail 0`).*

### 6.3 Frontend Code Quality & Linting
```bash
npm run lint --prefix client
```
*Expected output: `0 errors, 0 warnings`.*

### 6.4 Production Build Verification
```bash
npm run build --prefix client
```
*Compiles optimized assets into `client/dist/` via `rolldown-vite`.*

---

## 7. Production Deployment on Render Free Tier

Frontrow supports two deployment topologies on Render:

### Option 1: Render Split Architecture (`render.yaml` Blueprint)
Connect the repository in Render using [`render.yaml`](../render.yaml) (live deployment: [`https://frontrow-web-ti7x.onrender.com`](https://frontrow-web-ti7x.onrender.com) + [`https://frontrow-api-rzjj.onrender.com`](https://frontrow-api-rzjj.onrender.com)):
1. **`frontrow-api` (Node Web Service, `plan: free`, `rootDir: server`):**
   - Live API URL: [`https://frontrow-api-rzjj.onrender.com`](https://frontrow-api-rzjj.onrender.com)
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/health` ([`https://frontrow-api-rzjj.onrender.com/api/health`](https://frontrow-api-rzjj.onrender.com/api/health))
   - Key Env Vars: `NODE_ENV=production`, `TRUST_PROXY=1`, `SERVE_CLIENT=false`, `CROSS_SITE_COOKIES=true` (enables `SameSite=None; Secure` for cross-origin HTTP-only auth cookies), and `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` (skips the ~300 MB Chromium binary so builds stay fast and within Render Free Tier limits; ticket downloads automatically serve printable `.html` passes).
   - **Production Origin & Auth URLs:**
     - `FRONTEND_URL=https://frontrow-web-ti7x.onrender.com`
     - `CLIENT_URL=https://frontrow-web-ti7x.onrender.com`
     - `OAUTH_CALLBACK_BASE_URL=https://frontrow-api-rzjj.onrender.com`
     - `WEBAUTHN_RP_ID=frontrow-web-ti7x.onrender.com`
     - `WEBAUTHN_RP_ORIGIN=https://frontrow-web-ti7x.onrender.com`
   - **Email on Render Free Tier (Important):** **Render Free Web Services block outbound SMTP ports (`25`, `465`, and `587`).** Standard `SMTP_*` connections will time out on the free tier. Instead, set `EMAIL_FROM` along with one HTTPS port-443 API key (`SENDGRID_API_KEY`, `BREVO_API_KEY`, or `RESEND_API_KEY`), which [`server/src/utils/sendEmail.js`](../server/src/utils/sendEmail.js) uses automatically when configured. (`SMTP_*` works in local development and on Render Paid tiers.)
   - Also set `MONGO_URI`, `HEAD_ADMIN_EMAIL`, `HEAD_ADMIN_PASSWORD`, and optional payment/Cloudinary secrets.
2. **`frontrow-web` (Static Site, `rootDir: client`):**
   - Live Frontend URL: [`https://frontrow-web-ti7x.onrender.com`](https://frontrow-web-ti7x.onrender.com)
   - Build Command: `npm install && npm run build`
   - Publish Directory: `dist`
   - Rewrite Rule: `/*` -> `/index.html` (supports client-side React Router paths)
   - Key Env Var: `VITE_API_URL=https://frontrow-api-rzjj.onrender.com`

### Option 2: Single-Container Docker (`Dockerfile`)
Deploy one Render Docker Web Service using the root [`Dockerfile`](../Dockerfile):
- Uses `node:20-bookworm-slim` with system **Chromium** (`PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium`) for native PDF ticket generation.
- Builds `client/dist` during the Docker image build and runs `npm start --prefix server` with `SERVE_CLIENT=true`.
- Set `CROSS_SITE_COOKIES=false` (same-origin cookie mode) and leave `VITE_API_URL` unset so Axios defaults to `window.location.origin`.

---

## 8. Troubleshooting Common Issues

| Issue | Root Cause | Solution |
| :--- | :--- | :--- |
| `MongooseServerSelectionError` | MongoDB service is stopped or `MONGO_URI` is invalid | Start local `mongod` or verify `MONGO_URI` in `server/.env`. |
| `FATAL: JWT_SECRET must be configured...` | Missing or short `JWT_SECRET` in production | Set `JWT_SECRET` to >= 16 characters when `NODE_ENV=production`. |
| `CORS Error: Origin not allowed` | `FRONTEND_URL` / `CLIENT_URL` mismatch | Ensure `FRONTEND_URL` and `CLIENT_URL` include the exact client origin(s). |
| Auth cookie missing on split Render deployment | Cross-site cookie flags not enabled | Set `CROSS_SITE_COOKIES=true` and `SERVE_CLIENT=false` when frontend and backend are on different origins. |
| Ticket downloads as `.html` instead of `.pdf` | `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` on native Node | Expected graceful fallback on Render Node Free Tier; deploy with `Dockerfile` for full Chromium PDF rendering. |
| Emails fail or time out on Render Free Tier | Render Free blocks outbound SMTP ports `25`/`465`/`587` | Configure `SENDGRID_API_KEY`, `BREVO_API_KEY`, or `RESEND_API_KEY` + `EMAIL_FROM` for HTTPS port-443 delivery. |
| `TokenExpiredError: jwt expired` | Expired JWT in browser session or cookie | Sign in again via `/auth` (password, Google OAuth, or Passkey) to issue a fresh session. |
