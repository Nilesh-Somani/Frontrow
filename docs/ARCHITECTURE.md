# System Architecture & Technical Design

> For comprehensive visual architecture diagrams (system flowcharts, ER diagrams, sequence flows) and screen wireframes, see [docs/ARCHITECTURE_DIAGRAMS.md](ARCHITECTURE_DIAGRAMS.md) and [docs/WIREFRAMES.md](WIREFRAMES.md).

---

## 1. System Overview
**Online Event Booking and Management (Frontrow)** is a full-stack monorepo platform built for high-throughput event discovery, concurrency-safe ticket reservations, AES-256-GCM encrypted QR ticketing & gate check-in, dual-gateway payments (Razorpay + Stripe), passwordless WebAuthn passkeys & Google OAuth, live multi-language translation, real-time hybrid notifications, and granular role-based administration.

```mermaid
flowchart TB
    subgraph Client ["Client Layer (React 19 + Redux Toolkit + Vite Rolldown)"]
        UI[Attendee / Organizer / Scanner / Admin UI]
        ReduxStore[Redux State Store (20 Slices)]
        SSEHook[useNotifications / EventSource]
        PaymentHook[usePayment / Razorpay & Stripe]
    end

    subgraph Gateway ["Transport & Security Layer"]
        CORS[CORS Policy & Trust Proxy]
        SecGateway[Security Gateway & MongoDB TTL Rate Limiter]
        AuthRBAC[JWT Cookie / Bearer & 10-Domain RBAC]
    end

    subgraph Server ["Application Server (Node.js ESM + Express)"]
        AuthCtrl[Auth, Google OAuth, Passkeys & Appeals]
        EventCtrl[Events, Drafts, Editions, Reviews & Waitlist]
        BookingCtrl[Bookings, QR Crypto & Gate Verifier]
        PaymentCtrl[Razorpay & Stripe Dual-Mode Engine]
        AdminCtrl[Admin Moderation, Settings & Log Cleanup]
        NotifService[Hybrid SSE, WebRTC Signaling & Email]
        TranslationService[Currency & Live Translation Services]
    end

    subgraph Storage ["Persistence & External Services"]
        MongoDB[(MongoDB: 19 Collections + RateLimitRecord TTL)]
        Cloudinary[Cloudinary Media CDN]
        Gateways[Razorpay & Stripe APIs]
        Puppeteer[Puppeteer PDF Generator / HTML Fallback]
    end

    UI --> ReduxStore
    ReduxStore --> CORS
    CORS --> SecGateway
    SecGateway --> AuthRBAC
    SSEHook <--> NotifService
    PaymentHook <--> Gateways

    AuthRBAC --> AuthCtrl
    AuthRBAC --> EventCtrl
    AuthRBAC --> BookingCtrl
    AuthRBAC --> PaymentCtrl
    AuthRBAC --> AdminCtrl
    AuthRBAC --> TranslationService

    AuthCtrl <--> MongoDB
    EventCtrl <--> MongoDB
    BookingCtrl <--> MongoDB
    PaymentCtrl --> Gateways
    BookingCtrl --> Puppeteer
    AdminCtrl <--> MongoDB
    EventCtrl --> Cloudinary
```

---

## 2. Monorepo Structural Breakdown

### Frontend (`/client`)
- **Core Framework:** React 19 (`react ^19.2.0`, `react-dom ^19.2.0`) bundled with **Vite (Rolldown)** (`vite: npm:rolldown-vite@7.2.5`).
- **State Management:** Redux Toolkit (`@reduxjs/toolkit`, `react-redux`) structured into 20 domain slices (`auth`, `user`, `events`, `eventFilters`, `eventDraft`, `venues`, `notifications`, `analytics`, `categories`, `booking`, `payment`, `adminEvents`, `adminUsers`, `organizerApplications`, `permissions`, `adminAttendees`, `organizerAttendees`, `preferences`, `errors`, `auditLogs`).
- **Routing:** **React Router v6** (`react-router-dom ^6.22.0`) using `createBrowserRouter`, `RouterProvider`, route loaders (`client/src/utils/routeLoaders.js`), dedicated shell layouts (`MainLayout`, `AuthLayout`, `ErrorLayout`, `AdminShell`, `DataManagementLayout`), and permission-aware protection (`ProtectedRoute`, `GuestRoute`, `DashboardResolver`).
- **Real-Time Layer:** `useNotifications` hook maintaining a persistent Server-Sent Events (SSE) connection and WebRTC signaling client.
- **Auth & Gate Utilities:** `@simplewebauthn/browser` (Passkeys), `jsqr` (camera/file QR ticket scanning), `zxcvbn` (password strength), `@dnd-kit/*` (drag-and-drop event gallery sorting).
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`, `@tailwindcss/postcss`) with semantic light/dark theme tokens.

### Backend (`/server`)
- **Runtime Environment:** Node.js (ES Modules, `"type": "module"`).
- **Server Framework:** Express.js (`express ^4.21.2`) with centralized error handling (`errorHandler`) and standardized `ApiResponse` / `ApiError` envelopes.
- **Database Engine:** MongoDB via Mongoose 8 (`mongoose ^8.9.5`) across 19 collections plus the inline `RateLimitRecord` TTL collection.
- **Authentication & Multi-Factor Security:** Session-tracked JWTs (`eh_auth_token` HTTP-only cookie + Bearer fallback), `bcryptjs` hashing with password-reuse history (last 3 passwords), RFC 6238 TOTP 2FA, WebAuthn Passkeys (`@simplewebauthn/server`), Google OAuth 2.0 with email OTP connect verification, and signed short-lived `recoveryToken` suspension appeals.
- **Dual Payment Gateways:** Simultaneous **Razorpay** (`razorpay` SDK + HMAC SHA-256 signatures + webhooks) and **Stripe** (Checkout Sessions + refunds) with admin-configurable Test/Live mode and active platform selection via `PlatformSettings`.
- **Encrypted Ticketing & PDF Generation:** AES-256-GCM encrypted QR payloads (`TICKET_QR_SECRET`, `EH1.<iv>.<tag>.<ct>`) via `qrcode`, rendered into perforated admission passes by Puppeteer headless Chromium (with automatic `.html` fallback when Chromium is absent).
- **Localization & Translation:** Real-time currency conversion (`/api/currency/rates`) and dynamic UI translation hydration (`/api/translations/*`) supporting LibreTranslate, MyMemory, and Lingva providers.
- **Notification & Scheduling Engine:** In-memory SSE connection pool (`sseClients`), WebRTC room signaling (`webrtcRooms`), transactional Nodemailer dispatch, and daily automated log cleanup (`logCleanup.service.js`).

---

## 3. High-Concurrency Booking & Dual-Gateway Payment Engine

To ensure inventory integrity during concurrent ticket checkouts, the booking engine uses **Atomic Conditional Query Operations** (`$elemMatch` + `arrayFilters` + `$inc`) directly in MongoDB alongside idempotent `BookingIntent` claiming:

```mermaid
sequenceDiagram
    autonumber
    actor User as Attendee (Client)
    participant Server as Express Server
    participant DB as MongoDB
    participant Gateway as Razorpay / Stripe

    User->>Server: POST /api/payments/create-order (gateway: razorpay | stripe)
    Server->>DB: Validate ticket availability & event approval
    alt Free Ticket (price === 0)
        Server->>DB: Atomically reserve tickets ($inc sold & bookingsCount)
        Server->>Server: Encrypt AES-256-GCM QR token & generate PDF/HTML pass
        Server-->>User: 200 OK (Booking confirmed directly)
    else Paid Ticket (price > 0)
        Server->>Gateway: Create Razorpay Order OR Stripe Checkout Session
        Gateway-->>Server: Return orderId / sessionId & checkoutUrl
        Server->>DB: Persist Payment (created) + BookingIntent (created)
        Server-->>User: Return checkout parameters
        User->>Gateway: Complete checkout payment
        Gateway-->>User: Return proof / redirect with stripe_session_id
        User->>Server: POST /api/payments/verify
        Server->>Gateway: Verify HMAC SHA-256 signature OR Stripe session status
        Server->>DB: Claim BookingIntent atomically & reserve tickets
        Server->>Server: Encrypt QR token, render PDF/HTML, send email & SSE alert
        Server-->>User: 200 OK (Confirmed booking payload)
    end
```

### Concurrency & Lifecycle Guarantees
1. **Zero Overbooking:** `Event.findOneAndUpdate` matches `{ _id: eventId, isDeleted: false, tickets: { $elemMatch: { name: ticketName, sold: { $lte: maxAllowedSold } } } }` and atomically increments `tickets.$[t].sold` and `bookingsCount`.
2. **Idempotent Fulfillment:** `BookingIntent.findOneAndUpdate({ _id, status: "created" }, { $set: { status: "paid" } })` prevents duplicate bookings across concurrent `/verify` and `/webhook` calls.
3. **Cancellation Rollback & Waitlist Promotion:** Cancelling via `PATCH /api/bookings/:id/cancel` atomically transitions status, restores `tickets.$.sold` and `bookingsCount`, initiates Stripe/Razorpay refunds where applicable, and promotes FIFO entrants from `EventWaitlist`.

---

## 4. Role Hierarchy, Gate Scanners & 10-Domain RBAC Architecture

Frontrow enforces a **4-role user account hierarchy** plus **scoped gate scanner staff credentials**:

1. **Head Admin (`headAdmin`, Rank 3):**
   - Singleton account bootstrapped idempotently at startup (`HEAD_ADMIN_EMAIL`, `HEAD_ADMIN_PASSWORD`, `HEAD_ADMIN_USER_ID`), protected by a database unique partial index.
   - Supreme unchangeable authority across all operations; sole role permitted to create `admin` accounts.
2. **Administrator (`admin`, Rank 2):**
   - Created by the Head Admin (`POST /api/admin/users/create-admin`).
   - Capabilities are governed by per-account permissions stored on `User.permissions`. Cannot modify Head Admin, themselves, or equal/higher-rank accounts.
3. **Organizer (`organizer`, Rank 1):**
   - Event creator/host with per-account `User.permissions`.
   - Pending/unapproved organizers receive `PENDING_ORGANIZER_PERMISSIONS` (allowing drafting and event submission) and a 10-day completion window (`organizerLockState`), receiving full organizer operational permissions once approved.
4. **Attendee / User (`user`, Rank 0):**
   - Standard participant governed by the shared `RolePermission` (`role: "user"`) document.
5. **Gate Scanner Staff (`scanner`, Scoped `ScannerAccess` Credential):**
   - Intentionally stored in `ScannerAccess` rather than `User` so temporary (`temporary`, event-scoped with expiry) and permanent (`permanent`, organizer-scoped) gate staff are never counted as real user accounts and strictly hold `ticket_verify` permission for `/verify-ticket`.

### 10-Domain Granular RBAC Matrix (`server/src/config/permissions.js`)
Permissions span 10 domains: **Events**, **Categories**, **Bookings**, **Users**, **Organizers**, **Notifications**, **Settings**, **Analytics**, **Permissions**, and **Logging & Monitoring** (`error_logs_*`, `audit_logs_*`).

---

## 5. Authentication, Passkeys, Google OAuth & Suspension Recovery

- **HTTP-Only Cookie + Bearer Hybrid:** Sign-in issues a session-tracked JWT in both `eh_auth_token` HTTP-only cookie (`sameSite: "none"` + `secure: true` when `CROSS_SITE_COOKIES=true`) and response JSON.
- **WebAuthn Passkeys:** Users register platform/roaming authenticators in Security Settings (`/api/users/security/passkeys/*`) and sign in passwordlessly via `/api/auth/passkey/*` (`challengeToken` + discoverable credential support).
- **Google OAuth 2.0 + OTP Connect:** Supports Sign-In, Sign-Up, and Settings account linking. If a Google login matches an existing unlinked email account, Frontrow issues a 6-digit email OTP verification challenge (`/api/auth/oauth/verify-connect-otp`) before linking.
- **Account Suspension & Recovery Appeals:** Suspended users receive `403 ACCOUNT_SUSPENDED` with a 2-hour signed `recoveryToken`, allowing them to inspect their suspension reason (`GET /api/auth/suspension-status`) and submit appeals (`POST /api/auth/suspension-appeal`) reviewed by admins in `AdminUserManagement`.

---

## 6. UI Architecture & Custom Form Controls

The application enforces a centralized custom UI design system located at `client/src/ui/`:
- **Form Controls:** `Input`, `SearchInput`, `Select`, `MultiSelect`, `DatePicker`, `TimePicker`, `FileUpload`, `Checkbox`, `RadioGroup`, `Switch`, `Toggle`, `Textarea`, `Button`, `SaveButton`, `Form`, and `FormFieldError`.
- **Zero Native Browser Popups / Validation Bubbles:** All `<form>` elements enforce `noValidate` and use `validateFormElement()` / `resolveFieldValidationMessage()` (`client/src/utils/formValidation.js`) + `<FormFieldError />` (`role="alert"`, `aria-live="assertive"`), replacing native validation bubbles, native `<select>`, native `<input type="date">`, native time pickers, and native file inputs.
- **Global Custom DatePicker (`client/src/ui/DatePicker.jsx` & `client/src/utils/dateUtils.js`):** Portal-rendered, WAI-ARIA accessible calendar dialog supporting multi-view navigation (Days, Months, 20-Year pages), theme variants, presets, `min`/`max` range linking, and viewport-adaptive scaling (`regular`, `compact`, `ultra-compact`).
- **Search & URL Contract:** Filters serialize directly to semantic path segments (`/events/filter/...`, `/events/search/...`, `/my-bookings/status/...`) without `?`, `#`, or `=`.

---

## 7. Profile & Privacy Architecture

All registered users have access to `/profile` (with `/profile/section/:section` for editing and `/profile/:identifier` for read-only public views):
- Personal details (`firstName`, `middleName`, `lastName`, `phone`, `dateOfBirth`, `bio`, `website`, `address`) and Cloudinary avatar upload with SHA-256 deduplicated `avatarHistory`.
- Organizer profile completion tracking bar and 10-day deadline indicator.
- Granular `privacy.profileVisibility` toggles (`avatar`, `displayName`, `bio`, `email`, `phone`, `location`, `website`, `dateOfBirth`, and organizer business fields) enforced server-side.

---

## 8. Global Viewport, Root Scrolling & Overscroll Architecture

- **Global Layout Invariant:** Root viewport background and overscroll protection are maintained globally; pages never override root scrolling behavior.
- **Native Scrolling & Gestures:** Full native document vertical scrolling (`window.scrollY`) and horizontal trackpad/mobile Back/Forward gestures (`overscroll-behavior-x: auto`) work seamlessly while `overscroll-behavior-y: none` prevents rubber-band canvas leaks.
- **Theme Continuity:** `html` -> `body` -> `#root` -> shell consume `--bg-app` and `color-scheme: light dark`, updating instantaneously across Light, Dark, and System modes.

---

## 9. Deployment Architecture (Render Free Tier & Docker)

Frontrow supports two production-ready deployment topologies:
1. **Render Split Blueprint (`render.yaml`):**
   - `frontrow-api`: Render Free Node Web Service (`rootDir: server`, `healthCheckPath: /api/health`) running with `SERVE_CLIENT=false`, `CROSS_SITE_COOKIES=true`, `TRUST_PROXY=1`, and `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` (automatic `.html` ticket pass fallback).
   - `frontrow-web`: Render Static Site (`rootDir: client`, `npm install && npm run build`, publishes `dist/`) with SPA rewrite (`/*` -> `/index.html`) and `VITE_API_URL` pointing to the API service.
2. **Single-Container Docker (`Dockerfile`):**
   - Multi-workspace `node:20-bookworm-slim` image with system Chromium (`/usr/bin/chromium`) for full PDF ticket generation, pre-built `client/dist`, and `SERVE_CLIENT=true` so Express serves both `/api/*` and the SPA on a single same-origin domain (`CROSS_SITE_COOKIES=false`).
