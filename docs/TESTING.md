# Testing Strategy & Verification Guide

This document outlines the testing methodologies, automated Node.js test suites, concurrency validation strategies, linting/build verification, and manual quality assurance checklists implemented for the **Online Event Booking and Management Platform (Frontrow)**.

---

## 1. Test Architecture Overview

The verification strategy spans four layers:
1. **Automated Backend Integration & Unit Tests (`server/tests/`):** 29 test files (129 tests) executed with Node.js's built-in test runner (`node --test --test-concurrency=1 tests/**/*.test.js`, `node:test`, `node:assert/strict`) against an isolated MongoDB test database (`eventdb_test` / `MONGO_URI_TEST`).
2. **Automated Frontend Unit & Regression Tests (`client/tests/`):** 26 test files (129 tests) executed with `node --test tests/**/*.test.js` validating Redux slices, formatters, routing utilities, UI component contracts, i18n key parity, and security invariants.
3. **Static Code Analysis & Linting (`client/`):** ESLint 9 (`npm run lint --prefix client`) validating React hooks, dependency arrays, and ES2024 standards with 0 errors and 0 warnings.
4. **Production Bundle Compilation (`client/`):** `rolldown-vite v7.2.5` (`npm run build --prefix client`) verifying module bundling, vendor chunking, and CSS compilation.

---

## 2. Automated Backend Test Suites (`server/tests/` — 29 Files, 129 Tests)

| Test Suite File | Scope & Verified Behaviors |
| :--- | :--- |
| `admin_and_translation.test.js` | Admin event filters (category/organizer), custom category review, dashboard overview KPIs, Translation API metadata & bundle endpoint |
| `admin_hierarchy.test.js` | Role rank ordering (`user < organizer < admin < headAdmin`), idempotent singleton `initHeadAdmin`, audit log `UNKNOWN` action/resource validation |
| `analytics.test.js` | Organizer, User, and Admin `AnalyticsSnapshot` aggregation, event-scoped metrics, role-aware Categories Attended |
| `audit_and_event_slug_id.test.js` | `resolveValidObjectId`, safe `AuditLog` persistence on slug/username/composite `<slug>--<id>` routes, `getEventById` resolution |
| `auth.test.js` | `bcryptjs` password hashing, `JWT` generation and verification |
| `billing_and_sessions.test.js` | Billing persistence, legacy `paymentMethods` removal, stable session deduplication, session revocation enforcement |
| `booking_addresses_payments_email.test.js` | Saved labeled addresses (`Main`, `Office`, custom), default selection, booking checkout confirmation email & receipt |
| `booking.test.js` | Atomic inventory `$inc` & overbooking guard, cancellation rollback, event rename propagation, status filters, expired snapshot capture, deleted event safety |
| `email_api_providers.test.js` | HTTPS port-443 email provider dispatch & priority (`SENDGRID_API_KEY`, `BREVO_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`) for Render Free Tier SMTP port blocks, plus fallback behavior (7 tests) |
| `enhancements_e2e.test.js` | Billing/Razorpay status, Gate Scanner Staff (`ScannerAccess` temporary & permanent, not counted as users), saved events, drafts, payout preferences, fixed currency rates |
| `error_status_and_bulk_pagination.test.js` | 3-state `ErrorLog` lifecycle (`pending -> in_progress -> resolved`), server-side pagination, bulk user suspend/restore & bulk event/attendee actions |
| `eventLifecycle.test.js` | `parseStartTimeToHoursMinutes`, `getEventEndDateTime`, `isEventCompleted`, `resolveLocationName`, `createHistoricalSnapshot` |
| `events.test.js` | Unique slug auto-generation & collision suffixing, ObjectId/slug lookup, approval flow, soft delete, `parseSemanticEventFilters` |
| `google_otp_stripe_settings.test.js` | Google OAuth admin toggle, email OTP connect challenge (`verify-connect-otp`, `resend-connect-otp`), disconnect, Stripe dual-mode checkout & verify |
| `logging_and_permissions.test.js` | Source log sanitization (redacting passwords, tokens, 2FA secrets), error log CRUD/resolution, audit log filtering, shared `user` role vs per-account `organizer`/`admin` & `headAdmin` |
| `notifications.test.js` | Notification CRUD, unread counter, WebRTC peer room signaling, safe `internal-navigation` action URLs, daily organizer reminder deduplication |
| `oauth_stats_and_organizer_lifecycle.test.js` | Live public `/api/events/stats`, Google-only OAuth provider discovery & exchange, unapproved event isolation, 4-role model enforcement |
| `organizer_features.test.js` | Organizer 10-day incomplete/unapproved lock countdown, FIFO waitlist join/auto-promotion/leave, attendee messaging, organizer activity feed, multi-venue CRUD |
| `permissions_and_preferences_v2.test.js` | `dateFormat` validation, signup permissions, self-settings without `settings_manage`, pending vs approved organizer permissions, HeadAdmin-only admin creation |
| `permissions_api_e2e.test.js` | End-to-end API enforcement of shared `user` role, per-account `organizer` & `admin`, `headAdmin` supreme authority, and `permissions_manage` |
| `platform_settings_logs_cleanup_activity.test.js` | `PlatformSettings` singleton & Razorpay mode enforcement, log `limit <= 50` cap, `isMarked` preservation & log cleanup, 30-day activity feeds, organizer self-booking/waitlist `403` block |
| `preferences.test.js` | Language/currency/timezone validation, exchange rates & conversion, canonical UTC event timestamps, DB defaults |
| `profile.test.js` | `getMe` secret stripping, profile completion, `isProfilePublic` & field-level `profileVisibility` enforcement, organizer profile privacy |
| `razorpay_reviews_editions_invites.test.js` | `PlatformSettings`-controlled Razorpay mode, event review eligibility/images/takedown/restore, recurring editions (`1st/2nd Edition`), private email invites |
| `runtime_fixes_verification.test.js` | Organizer activity `200`, dashboard overview mapping, SSE `/api/notifications/stream?token=...`, upcoming/date filters, organizer booking active-event revenue |
| `security_gateway_and_username.test.js` | Canonical username validation & normalization, E11000 race-condition safety, availability API, rate limiting (`429` + `Retry-After`), prototype pollution, resource bounds, abusive scan detection |
| `suspension_recovery_passkey_render.test.js` | Suspension recovery tokens, `suspension-status`, `suspension-appeal`, admin appeal reject/approve & account restore, discoverable passkey options, mass-assignment guards, `/api/health`, raw Stripe/Razorpay webhook verification |
| `ticket_qr_and_verifier.test.js` | AES-256-GCM QR token encryption/decryption & tamper rejection, perforated `ticket.html` template, event-day window, inspect vs checkin, duplicate entry prevention |
| `user_settings_and_preferences.test.js` | INR + `1,000.00` defaults, number formats, web push prefs, DOB & SHA-256 avatar version history/reuse, ZIP verification, password reuse block (last 3 passwords) |

---

## 3. Automated Frontend Test Suites (`client/tests/` — 26 Files, 129 Tests)

| Test Suite File | Scope & Verified Behaviors |
| :--- | :--- |
| `admin_and_translation.test.js` | Dynamic locale Translation API hydration & fallback, AdminEventManagement filters & `AdminCategoriesModal`, AdminDashboard charts/alerts, `AdminSidebar` |
| `analytics.test.js` | `analyticsSlice` state & extraReducers, 3-mode chart selectors, Categories Attended bar graph |
| `audit_fixes_regression.test.js` | Locale JSON key parity across 10 languages, online location field visibility, `Textarea` string `onChange`, locked-organizer exemption, `axios` `/api` URL normalization |
| `categoriesAndSingleType.test.js` | Single-type category rejection/splitting, curated seed categories, responsive Home category row counts, best-criteria ranking |
| `customFormControls.test.js` | Custom UI barrel exports, zero native time/file inputs, `noValidate` forms, `resolveFieldValidationMessage`, `TimePicker` utils, CSS normalization |
| `dateFormatAndStorage.test.js` | All 7 user date formats, `storage.js` sessionStorage/cookie usage (never storing auth tokens in `localStorage`) |
| `datePicker.test.js` | Portal `DatePicker` architecture, zero native `<input type="date">`, 42-cell grid, `computeAdaptivePopoverMetrics` viewport scaling |
| `dropdown.test.js` | Portal `Dropdown` wrapping `Select`/`RoundedDropdown`, zero native `<select>`/`<option>`, collision detection & keyboard navigation |
| `enhancements_ui.test.js` | Desktop QR scanner & `ScannerAccess` UI, currency fixed/live modes, UserDashboard charts, MyBookings filters, OrganizerApplication draft & payout UI |
| `filtersCacheReviewsAndPayment.test.js` | 1-minute category `sessionStorage` cache, custom category icon fallback, `AdminWebsiteSettings`, dual-gateway checkout, reviews & private invites |
| `footerLinks.test.js` | Permission-aware footer visibility across Guest, `user`, `organizer`, `admin`, and `headAdmin` |
| `homePageTooltipsAndTheme.test.js` | Home input tooltips, light/dark theme compatibility, `@theme` gray tokens, DB-backed Stay Updated newsletter |
| `loadersLayoutsDocsAndEventUrl.test.js` | Canonical `<slug>--<id>` event URLs, `createBrowserRouter` + `RouterProvider`, `Button`/`SaveButton`/`OverlayLoader` wiring |
| `modal.test.js` | Viewport-bounded `Modal`, `ConfirmDialog`, responsive 2FA setup modal, keyboard/input stability |
| `organizer_enhancements.test.js` | 10-day organizer grace countdown, organizer charts/activity, inline edit/delete, waitlist, CSV/messaging, multi-venue settings |
| `pageTitleAndTooltip.test.js` | `formatPageTitle`, `getRouteDefaultTitle`, `usePageTitle` coverage across all pages, zero native `title="..."` or SVG `<title>` |
| `passwordStrength.test.js` | `zxcvbn` strength scoring, policy compliance, Unicode safety, user-info leak check |
| `preferences.test.js` | Language/currency/timezone datasets, currency conversion, UTC->viewer timezone formatting, `i18n` fallbacks, live preview |
| `profileSettingsResponsibility.test.js` | `/profile` vs `/settings` separation, sidebar domain ownership, `buildUserProfileUrl` |
| `routeUtils.test.js` | Semantic path builders/parsers (`buildEventUrl`, `buildBookingUrl`, `buildUserProfileUrl`, `buildErrorLogsUrl`, `buildAuditLogsUrl`, `buildAuthUrl`) without `?`, `#`, or `=` |
| `scrolling.test.js` | Root `overscroll-behavior-y: none`, `MainLayout` overflow constraints, natural internal dropdown/sidebar sizing |
| `settings_enhancements.test.js` | INR + `1,000.00` defaults, `numberFormat`, UserSettings sections |
| `shellLandingEventsFixes.test.js` | `index.html` favicon/title, `buildNotificationsStreamUrl` normalization, non-blocking guest modal, `EventGridCard` & bookmark sync |
| `theme.test.js` | `applyTheme` `.dark` & `data-theme`, resolution priority, early flash-prevention script |
| `toggle.test.js` | `Toggle.jsx` geometry/accessibility, `Switch.jsx` & `PermissionToggle.jsx` delegation, zero duplicate pill switches |
| `usernameValidation.test.js` | Client username length, boundaries, normalization, and reserved words |

---

## 4. Executing Automated Tests, Lint & Build

### Run Backend Test Suite
```bash
npm test --prefix server
```
**Observed Output:**
```text
ℹ tests 129
ℹ suites 0
ℹ pass 129
ℹ fail 0
ℹ skipped 0
```

### Run Frontend Test Suite
```bash
npm test --prefix client
```
**Observed Output:**
```text
ℹ tests 129
ℹ suites 0
ℹ pass 129
ℹ fail 0
ℹ skipped 0
```

### Run Frontend ESLint
```bash
npm run lint --prefix client
```
*Output: `0 errors, 0 warnings`.*

### Run Frontend Production Build
```bash
npm run build --prefix client
```
**Observed Output:**
```text
rolldown-vite v7.2.5 building client environment for production...
✓ 296 modules transformed.
...
✓ built in 735ms
```

---

## 5. Manual End-to-End Verification Checklist

| Flow | Steps to Verify | Expected Result |
| :--- | :--- | :--- |
| **Sign Up, Sign In & Passkeys** | 1. Navigate to `/auth/signup` (or `/auth/signin`)<br>2. Sign up/in via password, Google OAuth, or WebAuthn Passkey | HTTP-only `eh_auth_token` cookie & session issued; redirected to `/dashboard`. |
| **Suspension & Recovery Appeal** | 1. Suspend a test user in `/admin/users`<br>2. Attempt sign-in on `/auth/signin`<br>3. Submit appeal -> Admin approves in `/admin/users` | User sees suspension reason & appeal form, submits appeal, and regains login access once approved. |
| **Browse & Filter Events** | 1. Navigate to `/events`<br>2. Filter by category, tag, location, date range, or sort order | Semantic path updates (e.g., `/events/category/.../sortBy/...`) and event grid refreshes cleanly. |
| **Free, Razorpay & Stripe Checkout** | 1. Open `/booking/:id` for a free or paid event<br>2. Select saved address, gateway (`Razorpay` or `Stripe`), and payment method<br>3. Complete checkout | Free tickets confirm directly; paid tickets verify via `/api/payments/verify` and generate encrypted QR pass + PDF/HTML ticket. |
| **My Bookings & Ticket Download** | 1. Navigate to `/my-bookings` (or `/mybookings`)<br>2. View QR pass, download ticket, or cancel reservation | Encrypted `EH1.*` QR pass displays; PDF/HTML downloads; cancellation atomically restores seat capacity and promotes waitlist. |
| **Gate Scanner & QR Verification** | 1. Create temporary/permanent scanner pass in `/verify-ticket`<br>2. Sign in with scanner `accessCode` at `/auth`<br>3. Scan/verify an event-day ticket | Scanner is restricted to `/verify-ticket` and assigned event/organizer; duplicate scans report `ALREADY_CHECKED_IN`. |
| **Organizer Studio & Drafts** | 1. Navigate to `/create-event`<br>2. Auto-save draft across steps, manage venues, and publish event | Draft persists in `/api/event-draft`; published event enters `pending` moderation queue. |
| **Admin Moderation & Website Settings** | 1. Navigate to `/admin/events`, `/admin/permissions`, and `/admin/settings`<br>2. Approve events, update 10-domain RBAC, toggle Stripe/Razorpay modes, or run log cleanup | Permissions and `PlatformSettings` update immediately; marked audit/error logs are preserved during cleanup. |
| **Real-Time SSE Notifications** | 1. Trigger booking, event approval, or attendee message in another session | SSE `/api/notifications/stream` updates unread badge and displays popup alert across active tabs. |
