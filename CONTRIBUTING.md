# Contributing to Frontrow

Thank you for contributing to **Frontrow** (`frontrow-monorepo`), a full-stack event booking and ticketing platform built with React 19, Vite (Rolldown), Redux Toolkit, Node.js (ESM), Express, and MongoDB.

This guide summarizes the local development setup, codebase conventions, automated test suites, and pull request workflow.

---

## 1. Prerequisites

- **Node.js:** `>= 18.0.0` (Node 20 in `Dockerfile`; Node 22 in CI)
- **npm:** `v9+`
- **MongoDB:** `v6.0+` local server (`mongodb://127.0.0.1:27017`) or MongoDB Atlas URI

---

## 2. Local Development Setup

1. **Fork and clone the repository:**
   ```bash
   git clone https://github.com/Nilesh-Somani/Frontrow.git
   cd Frontrow
   ```

2. **Install root, server, and client workspace dependencies:**
   ```bash
   npm install
   ```

3. **Create local environment files from templates:**
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
   *(On Windows PowerShell: `Copy-Item server/.env.example server/.env` and `Copy-Item client/.env.example client/.env`.)*

   See [docs/SETUP.md](docs/SETUP.md) for all environment variable details, including Razorpay/Stripe Test & Live modes, Google OAuth, WebAuthn Passkeys, and HTTPS email APIs (`SENDGRID_API_KEY`, `BREVO_API_KEY`, `RESEND_API_KEY`) vs local `SMTP_*`.

4. **Start the development servers:**
   ```bash
   # Run backend (http://localhost:5000) and frontend (http://localhost:5173) concurrently
   npm run dev
   ```
   Or run each workspace individually:
   ```bash
   npm run dev --prefix server
   npm run dev --prefix client
   ```

5. **Optional database seeding & reset scripts (`server/`):**
   ```bash
   npm run db:seed --prefix server
   npm run db:seed:showcase --prefix server -- --confirm-reset
   npm run db:reset --prefix server -- --confirm-destructive-reset
   ```
   > **Note:** On normal startup, `server/src/server.js` runs idempotent `initHeadAdmin` and `initCategories` bootstrappers without dropping data. Never hand-edit the `<!-- DEMO_ACCOUNTS_START --> ... <!-- DEMO_ACCOUNTS_END -->` block in [README.md](README.md); it is synced by `seedShowcaseData.js`.

---

## 3. Architecture & Engineering Conventions

Please keep all contributions aligned with the platform's core invariants:

### 3.1 Clean, Semantic Path-Based URLs
- Internal navigation, event filters, sorting, pagination, profile sections, and error states use clean path-based URLs (e.g., `/events/category/.../sortBy/...`, `/events/<slug>--<id>`, `/auth/signin`)—avoid introducing `?`, `#`, or `=` query parameters for internal UI state.
- Route builders and parsers live in `client/src/utils/routeUtils.js` (with canonical `<slug>--<id>` helpers such as `buildEventDetailUrl` and `extractEventIdFromSegment`).

### 3.2 Custom, Theme-Matched UI Primitives
- Build interactive controls using the custom design-system primitives in `client/src/ui/` (`Dropdown`, `Select`, `DatePicker`, `TimePicker`, `FileUpload`, `Modal`, `ConfirmDialog`, `Tooltip`, `Toggle`, `Form`, `Button`, `Input`, `Textarea`, `Toast`).
- Avoid native `<select>`, `<input type="date">`, native `title="..."` attributes, SVG `<title>` tooltips, and `window.alert()` / `window.confirm()` / `window.prompt()` dialogs.
- Ensure all components support both Light and Dark themes via the project's CSS custom properties and Tailwind v4 `@theme` tokens (`client/src/index.css`).

### 3.3 Atomic Booking & Inventory Guarantees
- Never check ticket availability and increment `sold` / `bookingsCount` in separate non-atomic queries.
- Paid and free ticket reservations must use conditional MongoDB `findOneAndUpdate` (`$inc` + `$lte` capacity bounds + `arrayFilters`) together with idempotent `BookingIntent` claiming (`server/src/controllers/payment.controller.js`) and atomic seat rollback + FIFO `EventWaitlist` promotion on cancellation (`server/src/controllers/booking.controller.js`).
- Confirmed tickets must issue **AES-256-GCM** encrypted QR payloads (`EH1.*` via `server/src/utils/ticketCrypto.js`) and support Puppeteer PDF generation with `.html` fallback (`server/src/utils/generateTicketPdf.js`).

### 3.4 10-Domain Granular RBAC & Gate Scanner Isolation
- Authorization spans 10 canonical domains in `server/src/config/permissions.js`: `events`, `categories`, `bookings`, `users`, `organizers`, `notifications`, `settings`, `analytics`, `permissions`, and `logging`.
- Respect the role hierarchy and permission scoping:
  - `headAdmin`: singleton supreme authority.
  - `user`: shared role-level permissions (`RolePermission`).
  - `organizer` & `admin`: per-account permissions on the `User` document (pending organizers receive `getPendingOrganizerPermissions()` until approved).
  - `scanner`: isolated `ScannerAccess` gate staff credentials restricted strictly to `ticket_verify`.

### 3.5 Test Database Safety & Documentation Sync
- Automated backend tests connect via `server/src/config/db.js`, which enforces isolation to `eventdb_test` / `MONGO_URI_TEST` and aborts if pointed at a non-test database.
- Keep [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) updated whenever modules, routes, models, or docs are added, moved, or removed.

---

## 4. Testing, Linting & Build Verification

Both workspaces use Node.js's built-in test runner (`node:test` and `node:assert/strict`). Run all checks locally before opening a pull request:

```bash
# 1. Backend test suite (29 suites, 129 tests — sequential against isolated test DB)
npm test --prefix server

# 2. Frontend test suite (26 suites, 129 tests)
npm test --prefix client

# 3. Frontend ESLint check (0 errors, 0 warnings expected)
npm run lint --prefix client

# 4. Frontend production build check (rolldown-vite)
npm run build --prefix client
```

For suite-by-suite coverage details and manual QA flows, see [docs/TESTING.md](docs/TESTING.md).

---

## 5. Pull Request Process

1. Create a focused feature or fix branch from `main` (e.g., `feat/waitlist-notifications` or `fix/stripe-refund-currency`).
2. Keep commits small, atomic, and descriptive (e.g., `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`, `ci: ...`).
3. Add or update unit/integration tests in `server/tests/` or `client/tests/` covering your changes.
4. Confirm all 4 CI checks (`npm test --prefix server`, `npm test --prefix client`, `npm run lint --prefix client`, `npm run build --prefix client`) pass cleanly.
5. Open a pull request against `main` describing the problem, solution, and verification results.

---

## 6. Code of Conduct & Security

- Be respectful, constructive, and collaborative in issues, code reviews, and discussions.
- Do **not** disclose security vulnerabilities in public issues or pull requests. Follow [SECURITY.md](SECURITY.md) for private reporting.
