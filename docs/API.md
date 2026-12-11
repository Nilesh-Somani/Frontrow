# API Specification & Reference

This document provides a comprehensive specification of all REST, SSE, and health endpoints exposed by the Frontrow backend (`/api/*`, `/health`, `/healthz`).

---

## 1. Global Conventions

### Base URL
- Development: `http://localhost:5000/api`
- Production (Split or Single-Container): `https://<your-domain>/api`

### Standard Response Envelope
Most endpoints return the standardized `ApiResponse` JSON envelope:

```json
{
  "statusCode": 200,
  "data": { ... },
  "message": "Operation completed successfully",
  "success": true
}
```

> **Note:** `/api/event-draft` returns the draft object directly (or `null` when no draft exists) on `GET` / `POST` and `{ "message": "Draft cleared" }` on `DELETE`.

### Error Response Envelope
Errors thrown via `ApiError` and formatted by the global error middleware follow:

```json
{
  "statusCode": 400,
  "data": null,
  "message": "Specific error description",
  "success": false,
  "errors": []
}
```

### Authentication & Session Headers
Protected endpoints accept either:
1. **HTTP-only session cookie:** `eh_auth_token` (automatically set on sign-in/sign-up/OAuth/passkey verification and sent when `withCredentials: true`).
2. **Bearer token header:**
   ```http
   Authorization: Bearer <token>
   ```
3. **Client session tracking header (optional):**
   ```http
   x-session-id: <clientSessionUuid>
   ```

For SSE streams (`GET /api/notifications/stream`), the JWT may also be supplied via `?token=<jwt>` when cookies are unavailable across origins.

---

## 2. Health & Readiness Endpoints

- `GET /health`
- `GET /healthz`
- `GET /api/health`
- **Access:** Public (exempt from `/api` rate limiting on `/health` and `/healthz`; `/api/health` shares readiness handler)
- **Response (200 OK when MongoDB connected; 503 Service Unavailable otherwise):**
```json
{
  "status": "ok",
  "database": "connected",
  "uptime": 142,
  "timestamp": "2026-12-11T12:00:00.000Z"
}
```

---

## 3. Authentication, OAuth, Passkeys & Suspension Recovery (`/api/auth`)

### 3.1 Register User
- **Method:** `POST`
- **Path:** `/api/auth/register`
- **Access:** Public (rate-limited: 10 / 15 min per IP)
- **Request Body:**
```json
{
  "firstName": "Jane",
  "middleName": "",
  "lastName": "Doe",
  "userId": "janedoe",
  "email": "jane@example.com",
  "password": "Password123!",
  "role": "user",
  "preferences": {
    "language": "en",
    "currency": "INR",
    "timezone": "Asia/Kolkata",
    "theme": "system",
    "dateFormat": "MMM D, YYYY"
  }
}
```
> Only `"user"` or `"organizer"` can be requested at registration; admin/headAdmin accounts cannot be self-registered. Pending organizers receive limited draft/submission permissions until approved.
- **Response (201 Created):**
```json
{
  "statusCode": 201,
  "data": {
    "token": "eyJhbGciOi...",
    "user": {
      "_id": "673cf8290e2417c8008a32b1",
      "userId": "janedoe",
      "email": "jane@example.com",
      "role": "user",
      "profile": {
        "firstName": "Jane",
        "lastName": "Doe"
      },
      "permissions": { ... }
    }
  },
  "message": "User registered successfully",
  "success": true
}
```

### 3.2 Login (User, Organizer, Admin, Head Admin, or Gate Scanner Staff)
- **Method:** `POST`
- **Path:** `/api/auth/login`
- **Access:** Public (rate-limited: 10 / min per IP, 15 / 5 min per target identifier hash)
- **Request Body:**
```json
{
  "identifier": "jane@example.com",
  "password": "Password123!"
}
```
> `identifier` accepts a user's `email`, `userId`, or a gate scanner's `accessCode` (`scan_*`).
- **Response (200 OK — Standard Sign-In):** Returns `{ token, user }` and sets `eh_auth_token` HTTP-only cookie.
- **Response (200 OK — 2FA Challenge Required):**
```json
{
  "statusCode": 200,
  "data": {
    "requires2FA": true,
    "tempToken": "eyJhbGciOi..."
  },
  "message": "Two-factor authentication code required",
  "success": true
}
```
- **Response (403 Forbidden — Suspended Account):**
```json
{
  "statusCode": 403,
  "success": false,
  "code": "ACCOUNT_SUSPENDED",
  "message": "Your account has been suspended. You can review the reason and submit a recovery request.",
  "data": {
    "suspended": true,
    "reason": "Policy violation",
    "suspendedAt": "2026-12-01T10:00:00.000Z",
    "appealStatus": "none",
    "appealMessage": "",
    "appealSubmittedAt": null,
    "adminNote": "",
    "recoveryToken": "eyJhbGciOi..."
  }
}
```

### 3.3 Verify 2FA Login Challenge
- **Method:** `POST`
- **Path:** `/api/auth/verify-2fa`
- **Access:** Public (requires valid 5-minute `tempToken`; rate-limited: 5 / 5 min per session/IP)
- **Request Body:** `{ "tempToken": "eyJhbGciOi...", "token": "123456" }`
- **Response (200 OK):** `{ token, user }` + `eh_auth_token` cookie.

### 3.4 Logout
- **Method:** `POST`
- **Path:** `/api/auth/logout`
- **Access:** Authenticated (`protect`)
- **Behavior:** Pulls current `sessionId` from `user.sessions` and clears `eh_auth_token` cookie.

### 3.5 Check Username / Email Availability
- **Method:** `GET`
- **Paths:**
  - `/api/auth/check-availability?field=userId&value=janedoe`
  - `/api/auth/check-username?field=username&value=janedoe`
- **Access:** Public (rate-limited: 40 / min per IP)
- **Query Params:** `field` (`"userId" | "username" | "email"`), `value` (string)
- **Response (200 OK):** `{ available, valid, normalized, reason }`

### 3.6 Suspension Status & Recovery Appeals
- `GET /api/auth/suspension-status`: Public endpoint gated by short-lived `recoveryToken` (`?recoveryToken=...`, `Authorization: Bearer ...`, or `x-recovery-token` header). Returns `{ maskedEmail, suspended, reason, suspendedAt, appealStatus, appealMessage, appealSubmittedAt, adminNote }`.
- `POST /api/auth/suspension-appeal`: Public rate-limited endpoint gated by `recoveryToken`. Request body `{ "recoveryToken": "...", "message": "..." }` (10–1000 chars). Submits appeal (`status: "pending"`) and notifies active admins / Head Admin.

### 3.7 Google OAuth 2.0 & Email OTP Linking
- `GET /api/auth/oauth/providers`: Returns enabled/configured OAuth providers (`google`, controlled by `PlatformSettings.googleAuthEnabled` and `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`).
- `GET /api/auth/oauth/:provider` (and `/mode/:mode`, `/mode/:mode/role/:role`): Initiates Google OAuth flow (`mode`: `signin` | `signup` | `connect`, `role`: `user` | `organizer`).
- `GET /api/auth/oauth/:provider/callback`: Google OAuth callback; redirects to client `/auth/oauth/callback/*` with one-time `code` or challenge token (or error route on failure).
- `POST /api/auth/oauth/exchange`: Exchanges one-time OAuth session code for `{ token, user }`.
- `POST /api/auth/oauth/verify-connect-otp`: Verifies 6-digit email OTP challenge when signing in with an unlinked Google account matching an existing email, linking Google and issuing a session.
- `POST /api/auth/oauth/resend-connect-otp`: Re-dispatches the email OTP for pending Google account linking.

### 3.8 WebAuthn / Passkey Authentication
- `GET /api/auth/passkey/authentication-options`: Public; accepts optional `?identifier=<email|userId>` or issues a discoverable credential challenge (`challengeToken` + WebAuthn options). Returns `403 ACCOUNT_SUSPENDED` with `recoveryToken` if the matched account is suspended.
- `POST /api/auth/passkey/authenticate`: Public; verifies `{ credential, challengeToken }`, updates signature counter, issues `{ token, user }` (bypasses TOTP 2FA since the hardware/platform authenticator is a second factor).

---

## 4. Users, Profile, Security & Preferences (`/api/users`)

All endpoints except `/profile/:identifier` require authentication (`protect`).

### 4.1 Profile & Avatar Versions
- `GET /api/users/me`: Returns sanitized current user with `permissions`, `oauth`, `organizerLockState`, and (for organizers) triggers daily incomplete-profile reminder checks.
- `GET /api/users/profile/:identifier`: Optional-auth (`optionalAuth`) public profile lookup by `userId` or `_id`. Enforces `privacy.isProfilePublic` and granular `privacy.profileVisibility` flags.
- `PUT /api/users/profile`: Updates `profile` (`firstName`, `middleName`, `lastName`, `phone`, `dateOfBirth`, `avatar`, `bio`, `website`, `address`) and `privacy`. Automatically appends unique avatars to `profile.avatarHistory`.
- `PUT /api/users/profile/avatar/:versionId`: Restores a previous avatar from `avatarHistory`.
- `DELETE /api/users/profile/avatar/:versionId`: Deletes an entry from `avatarHistory`.

### 4.2 Preferences, Organizer Profile & Activity
- `PUT /api/users/settings`: Updates `settings.preferences` (`language`, `currency`, `timezone`, `theme`, `dateFormat`, `numberFormat`), `settings.notifications`, and privacy toggles.
- `PUT /api/users/organizer`: Updates organizer business/venue profile fields.
- `GET /api/users/organizer-application/draft`: Fetches saved partial organizer application draft.
- `PUT /api/users/organizer-application/draft`: Saves partial organizer application draft.
- `DELETE /api/users/organizer-application/draft`: Clears organizer application draft.
- `GET /api/users/organizer/payout`: Fetches organizer payout preferences (`OrganizerPayout` + `organizerProfile.payoutPreferences`).
- `PUT /api/users/organizer/payout`: Updates organizer payout method (`bank`, `upi`, `razorpay_linked`), schedule (`after_event`, `during_event`, `per_booking`), and bank/UPI details.
- `GET /api/users/activity`: Returns user activity feed (last 30 days, max 30 items).
- `GET /api/users/organizer/activity`: Returns organizer event/booking activity feed (last 30 days, max 30 items).

### 4.3 Security: Password, 2FA, Passkeys, Sessions & OAuth
- `PUT /api/users/password`: Updates password (rate-limited: 5 / 15 min; blocks reusing any of the last 3 previous passwords).
- `POST /api/users/security/2fa/setup`: Generates TOTP secret and QR Data URL.
- `POST /api/users/security/2fa/verify`: Verifies TOTP code and enables 2FA (rate-limited: 5 / 5 min).
- `POST /api/users/security/2fa/disable`: Disables TOTP 2FA after password/code verification.
- `PUT /api/users/security/2fa`: Updates 2FA settings.
- `GET /api/users/security/passkeys`: Lists registered passkeys (metadata only).
- `GET /api/users/security/passkeys/registration-options`: Generates WebAuthn registration options.
- `POST /api/users/security/passkeys/register`: Verifies and stores public key credential (`{ credential, passkeyName }`).
- `PUT /api/users/security/passkeys/:id`: Renames a passkey (`{ name }`).
- `DELETE /api/users/security/passkeys/:id`: Removes a passkey.
- `GET /api/users/sessions`: Lists active browser/device sessions.
- `POST /api/users/sessions/heartbeat`: Refreshes current session `lastActive` timestamp.
- `DELETE /api/users/sessions/other`: Revokes all sessions except current `sessionId`.
- `DELETE /api/users/sessions/:sessionId`: Revokes a specific session.
- `POST /api/users/oauth/google/disconnect`: Disconnects linked Google OAuth account.

### 4.4 Billing, Saved Addresses & Saved Events
- `GET /api/users/billing`: Returns billing details (`address`, `city`, `state`, `zip`, `country`, `taxId`, `businessName`).
- `PUT /api/users/billing`: Validates postal/ZIP code and updates billing details.
- `GET /api/users/addresses`: Lists saved labeled addresses (`Main`, `Home`, `Office`, `Work`, `Billing`, `Other`).
- `POST /api/users/addresses`: Adds a saved address.
- `PUT /api/users/addresses/:id`: Updates a saved address.
- `PUT /api/users/addresses/:id/default`: Marks an address as default.
- `DELETE /api/users/addresses/:id`: Removes a saved address.
- `GET /api/users/saved-events`: Lists user's bookmarked/saved events.
- `POST /api/users/saved-events/:eventId`: Toggles saving/bookmarking an event.
- `DELETE /api/users/saved-events/:eventId`: Toggles/removes a saved event.

---

## 5. Events API (`/api/events`)

### 5.1 Public Discovery, Filters & Stats
- `GET /api/events` (and semantic path route `GET /api/events/filter/*`):
  - **Access:** Public (`optionalAuth` enables `myEvents=true` for organizers and `allEvents=true` for authorized admins).
  - **Query Parameters:**
    - `search` (string): Regex match on title, description, tags.
    - `category` (string): Category slug, name, or ObjectId.
    - `tag` (string): Tag filter.
    - `location` (string): Physical city, state, country, or address match.
    - `dateFrom`, `dateTo` (`YYYY-MM-DD` / ISO date): Date window filtering.
    - `upcoming` / `upcomingOnly` (`"true"`): Upcoming events filter.
    - `priceMin`, `priceMax` (number): Ticket price bounds.
    - `sortBy` (`"date"` | `"price"` | `"popularity"` | `"title"`), `order` (`"asc"` | `"desc"`).
    - `myEvents` (`"true"`), `allEvents` (`"true"`).
    - `page` (default `1`), `limit` (clamped `<= 100`).
  - **Semantic Filter Route Example:**
    `/api/events/filter/search/Tech/category/conference/date/from/2026-11-01/to/2026-12-31/sortBy/date/page/1`
- `GET /api/events/featured`: Featured approved public events.
- `GET /api/events/upcoming`: Upcoming approved public events.
- `GET /api/events/stats`: Live platform metrics (`totalEvents`, `totalBookings`, `totalOrganizers`, `totalCities`).
- `GET /api/events/tags`: Distinct event tags.
- `GET /api/events/filters/base`: Base filter facets (categories, cities, price range).
- `GET /api/events/filters/dependent`: Dependent facets filtered by current selection.
- `GET /api/events/:id`: Fetches single event by ObjectId, `slug`, or composite `<slug>--<id>`. Private or unapproved events require organizer, invited guest, or authorized admin access.

### 5.2 Organizer Event CRUD & Recurring Editions
- `GET /api/events/my/events`: Requires `events_create`, `events_edit`, `events_delete`, or `events_manage`. Lists organizer's own events across all approval statuses.
- `POST /api/events`: Requires `events_create`.
  - **Request Body:**
  ```json
  {
    "title": "Cloud Native Con",
    "description": "Deep dive into microservices and Kubernetes",
    "categories": ["673cf82a0e2417c8008a32b3"],
    "tags": ["cloud", "kubernetes"],
    "eventType": "public",
    "date": "2026-12-01T00:00:00.000Z",
    "startTime": "09:00 AM",
    "durationHours": 8,
    "timezone": "Asia/Kolkata",
    "currency": "INR",
    "currencyRateMode": "live",
    "location": {
      "mode": "physical",
      "physical": {
        "venueSnapshot": {
          "name": "Convention Center Hall A",
          "address": "123 Innovation Blvd",
          "city": "Bengaluru",
          "state": "Karnataka",
          "country": "India"
        }
      }
    },
    "images": {
      "cover": { "url": "https://res.cloudinary.com/.../cover.jpg", "alt": "Cover" },
      "card": { "url": "https://res.cloudinary.com/.../card.jpg", "alt": "Card" }
    },
    "tickets": [
      { "name": "Early Bird", "price": 499, "quantity": 100 }
    ],
    "capacity": 100,
    "allowWaitList": true
  }
  ```
- `PUT /api/events/:id`: Requires `events_edit`. Updates an event (organizer owner or admin).
- `DELETE /api/events/:id`: Requires `events_delete`. Soft-deletes event (`isDeleted: true`).
- `POST /api/events/:id/editions`: Requires `events_create`. Creates the next recurring edition (`1st Edition`, `2nd Edition`, etc.) linked via `seriesId` and `parentEvent`, defaulting to `approvalStatus: "pending"`.
- `POST /api/events/:id/invite`: Sends private or public event invitations (`emails`, `message`) via in-app notification (for existing users) and email.

### 5.3 Event Reviews
- `GET /api/events/:id/reviews/eligibility`: Optional-auth; checks whether user has a confirmed booking / attended and has not yet reviewed.
- `POST /api/events/:id/reviews`: Authenticated; posts rating (`1`–`5`), `comment`, and optional uploaded `images`, recalculating `event.rating`.
- `PATCH /api/events/:id/reviews/:reviewId/takedown`: Requires `events_manage` or `events_approve`. Moderates (`takedown` / `restore`) a review and updates `event.rating`.

### 5.4 Event Waitlist
- `GET /api/events/:id/waitlist/status`: Optional-auth; returns `allowWaitList`, per-tier sold-out status, queue counts, and caller's entries.
- `POST /api/events/:id/waitlist`: Requires `bookings_create`. Joins FIFO waitlist for a sold-out tier (`{ ticketName, quantity }`). Organizers are blocked (`403`) from joining waitlists on their own events.
- `DELETE /api/events/:id/waitlist`: Authenticated; leaves active waitlist entry.
- `GET /api/events/:id/waitlist`: Requires `events_edit`, `bookings_status`, or `bookings_manage`. Returns full waitlist entries for organizer/admin.

---

## 6. Event Drafts API (`/api/event-draft`)

All routes require `protect` and `requirePermission("events_create")`. One persistent draft is maintained per organizer.

- `GET /api/event-draft`: Returns the organizer's current `EventDraft` document (or `null`).
- `POST /api/event-draft`: Upserts partial wizard fields (`title`, `description`, `categories`, `tags`, `eventType`, `date`, `startTime`, `durationHours`, `timezone`, `currency`, `originalCurrency`, `currencyRateMode`, `lockedExchangeRates`, `payoutConfig`, `startsAt`, `endsAt`, `location`, `images`, `tickets`, `capacity`, `allowWaitList`, `highlights`, `schedule`, `policies`, `lastStep`).
- `DELETE /api/event-draft`: Deletes the organizer's draft upon publishing or reset.

---

## 7. Bookings & Ticket Verification API (`/api/bookings`)

### 7.1 Attendee Bookings
- `GET /api/bookings/my-bookings`: Requires `bookings_view`. Supports `page`, `limit`, `status` (`confirmed`, `cancelled`, `refunded`), `dateFrom`, `dateTo`, `eventMode`, `category`. Returns enriched bookings with `resolvedEvent`, `ticketCode`, `isExpired`, and `canCancel`.
- `GET /api/bookings/my-bookings/status/:status`: Path-param alias for status-filtered bookings.
- `GET /api/bookings/:id/pass`: Requires `bookings_view`. Returns booking with guaranteed encrypted `qrToken`, `qrCode` Data URL, and `ticketCode` for the digital pass view.
- `GET /api/bookings/:id/ticket`: Requires `bookings_view`. Streams branded PDF ticket (`application/pdf`, or `.html` fallback if Chromium is omitted via `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`).
- `PATCH /api/bookings/:id/cancel`: Requires `bookings_cancel`. Atomically cancels a `confirmed` booking, restores `tickets.$.sold` and `bookingsCount`, promotes FIFO waitlist entries, and initiates Stripe/Razorpay refund tracking where applicable.

### 7.2 Organizer Attendees & Gate Verification
- `GET /api/bookings/organizer`: Requires `bookings_status` or `bookings_manage`. Paginated attendee roster (`search`, `status`, `eventId`, `sortBy`, `includeArchived`) with check-in and status summary stats.
- `PATCH /api/bookings/organizer/bulk`: Requires `bookings_status` or `bookings_manage`. Bulk action (`confirm`, `cancel`, `checkin`) over `bookingIds`.
- `POST /api/bookings/organizer/message`: Requires `bookings_status` or `bookings_manage`. Sends in-app announcement notification and optional email copy to selected/filtered attendees.
- `GET /api/bookings/organizer/verify-events`: Requires `bookings_status`, `bookings_manage`, or `ticket_verify` (including `scanner` accounts). Lists approved events with event-day status, check-in stats, and recent check-ins.
- `POST /api/bookings/verify-ticket`: Requires `bookings_status`, `bookings_manage`, or `ticket_verify`.
  - **Request Body:** `{ "token": "EH1.<iv>.<tag>.<ct>", "mode": "checkin" | "inspect", "eventId": "..." }`
  - **Behavior:** Decrypts AES-256-GCM QR token (`TICKET_QR_SECRET`), validates organizer/scanner scope and event-day window, rejects duplicates/cancelled tickets, and atomically records `checkIn` metadata (`checkedInBy`, `checkedInByScanner`, `gateLabel`, `scanCount`).

### 7.3 Admin Bookings Maintenance
- `GET /api/bookings/admin/all`: Requires `bookings_manage`. Lists all platform bookings.
- `POST /api/bookings/admin/backfill-snapshots`: Requires `bookings_manage`. Idempotently backfills `historicalSnapshot` on older bookings.

---

## 8. Gate Scanners API (`/api/scanners`)

All routes require `protect` and `requireAnyPermission(["bookings_status", "bookings_manage"])`. Scanner accounts themselves are blocked from creating or modifying scanner credentials.

- `GET /api/scanners`: Lists scanner credentials created by the organizer (or all for `headAdmin`).
- `POST /api/scanners`: Creates one or up to 20 batch gate scanner credentials (`name`, `gateLabel`, `gates[]`, `scope`: `"temporary"` | `"permanent"`, `eventId` required for temporary, `expiresAt`/`expiresHours`, `customAccessCode`, `passcode`). Returns `plainPasscode` once at creation.
- `PATCH /api/scanners/:id`: Updates `isActive` (activate/revoke), `name`, `gateLabel`, `expiresAt`, or regenerates passcode.
- `DELETE /api/scanners/:id`: Deletes a scanner credential.

---

## 9. Payments API (`/api/payments`)

### 9.1 Gateway Configuration
- `GET /api/payments/config`: Authenticated (`protect`). Returns active `paymentPlatform` (`"razorpay"` | `"stripe"` | `"both"`), `razorpay` mode/enabled state, `stripe` mode/enabled/publishableKey state, `enabledPaymentMethods` (`card`, `upi`, `netbanking`, `wallet`, `emi`, `paylater`), and `environment`. Public mode keys are only exposed to authorized admins.

### 9.2 Ticket Order Creation & Verification (Free, Razorpay, Stripe)
- `POST /api/payments/create-order`: Requires `bookings_create` (rate-limited: 20 / min).
  - **Request Body:**
  ```json
  {
    "eventId": "673cf8300e2417c8008a32b5",
    "ticketName": "General Admission",
    "quantity": 2,
    "attendanceMode": "physical",
    "gateway": "razorpay",
    "paymentMethod": "card",
    "attendee": {
      "first_name": "Jane",
      "last_name": "Doe",
      "email": "jane@example.com",
      "phone": "+919876543210",
      "billing_address": "123 Main St",
      "city": "Bengaluru",
      "state": "Karnataka",
      "zip_code": "560001",
      "country": "India"
    }
  }
  ```
  - **Free Ticket (`price === 0`):** Atomically reserves seats, creates confirmed `Booking`, generates AES-256-GCM `qrToken` + `ticketCode` + PDF/HTML ticket, dispatches email & notifications, and returns `{ isFree: true, booking, orderId, amount: 0 }`.
  - **Paid Ticket (`gateway: "razorpay"`):** Creates Razorpay order + `Payment` + `BookingIntent`, returning `{ gateway: "razorpay", orderId, amount, currency, razorpayKeyId, mode, prefill, ... }`.
  - **Paid Ticket (`gateway: "stripe"`):** Creates Stripe Checkout Session + `Payment` + `BookingIntent`, returning `{ gateway: "stripe", sessionId, checkoutUrl, publishableKey, amount, currency, mode, ... }`.

- `POST /api/payments/verify`: Requires `bookings_create` (rate-limited: 20 / min).
  - **Razorpay Payload:** `{ "gateway": "razorpay", "razorpay_order_id": "order_...", "razorpay_payment_id": "pay_...", "razorpay_signature": "..." }`
  - **Stripe Payload:** `{ "gateway": "stripe", "stripe_session_id": "cs_..." }` (or `sessionId`)
  - **Behavior:** Verifies HMAC SHA-256 signature (Razorpay) or retrieves paid Checkout Session (Stripe), claims `BookingIntent` idempotently, atomically reserves seats, creates `Booking` with QR pass + PDF/HTML ticket, and dispatches confirmation email & notifications.

### 9.3 Organizer Registration Checkout
- `POST /api/payments/organizer-registration/order`: Requires `organizers_apply`. Multipart `form-data` accepting application fields, payout preferences, and files (`businessLicense`, `insuranceDocument`, `identityDocument`, `venuePhotos` up to 6). Creates Razorpay order for `ORGANIZER_REGISTRATION_FEE` (default `499` INR).
- `POST /api/payments/organizer-registration/verify`: Requires `organizers_apply`. Verifies payment signature, promotes user role to pending `organizer` with `getPendingOrganizerPermissions()`, saves `organizerProfile` & `OrganizerPayout`, and clears draft.

### 9.4 Razorpay Webhook
- `POST /api/payments/webhook`: Raw JSON body verified with `RAZORPAY_WEBHOOK_SECRET` HMAC SHA-256 header (`x-razorpay-signature`) for `payment.captured` / `order.paid` reconciliation.

---

## 10. Notifications & Newsletter API (`/api/notifications`)

### 10.1 Newsletter (Public / Optional-Auth)
- `GET /api/notifications/newsletter/status`: Checks subscription status for `?email=...` or signed-in user.
- `POST /api/notifications/newsletter/subscribe`: Subscribes guest or authenticated user email (`{ email, source, preferences }`).
- `POST /api/notifications/newsletter/unsubscribe`: Unsubscribes via email or cryptographic `token`.

### 10.2 In-App Notifications, SSE & WebRTC (Protected)
- `GET /api/notifications`: Requires `notifications_view`. Supports `page`, `limit` (`<= 50`), `unreadOnly`.
- `GET /api/notifications/unread-count`: Requires `notifications_view`. Returns `{ unreadCount }`.
- `GET /api/notifications/stream`: Requires `notifications_view`. Persistent `text/event-stream` SSE connection with 25s heartbeat comments.
- `PATCH /api/notifications/read-all`: Requires `notifications_manage`. Marks all user notifications as read.
- `PATCH /api/notifications/:id/read`: Requires `notifications_manage`. Marks a single notification as read (IDOR-checked).
- `DELETE /api/notifications/:id`: Requires `notifications_manage`. Deletes a notification (IDOR-checked).
- `POST /api/notifications/signal` (and alias `POST /api/notifications/webrtc-signal`): Requires `notifications_manage`. Relays WebRTC room `join`, `leave`, `offer`, `answer`, and `candidate` signals over SSE.

---

## 11. Admin, Moderation, RBAC & Platform Settings (`/api/admin`)

All `/api/admin/*` routes require `protect` and `adminRateLimiter` (100 / min per admin), plus granular permissions.

### 11.1 Role Model & Hierarchy
The platform enforces a 4-role account hierarchy plus scoped `scanner` staff credentials:
- `headAdmin` (Rank 3 — Singleton Supreme Authority): Initialized idempotently from `HEAD_ADMIN_EMAIL` / `HEAD_ADMIN_PASSWORD` / `HEAD_ADMIN_USER_ID`. Possesses unchangeable implicit access to all operations, cannot be modified/suspended/demoted, and is the only role allowed to create `admin` accounts.
- `admin` (Rank 2): Created by Head Admin with per-account `user.permissions` flags.
- `organizer` (Rank 1): Event creator with per-account `user.permissions`. Pending organizers start with `PENDING_ORGANIZER_PERMISSIONS` (view events, create drafts/events, view/create/cancel personal bookings, apply, notifications) and receive full organizer permissions upon approval.
- `user` (Rank 0): Standard attendee governed by the shared `RolePermission` (`role: "user"`) document.
- `scanner` (Scoped Staff Credential): Stored in `ScannerAccess` (not `User`), strictly restricted to `ticket_verify` on its organizer's events (or single assigned event if `temporary`).

### 11.2 Granular RBAC Matrix (10 Domains)
Configured in `server/src/config/permissions.js`:
1. **Events (`events`)**: `events_view`, `events_manage`, `events_create`, `events_edit`, `events_delete`, `events_approve`
2. **Categories (`categories`)**: `categories_manage`, `categories_create`, `categories_edit`, `categories_delete`
3. **Bookings (`bookings`)**: `bookings_view`, `bookings_create`, `bookings_cancel`, `bookings_status`, `bookings_manage`
4. **Users (`users`)**: `users_view`, `users_manage`, `users_edit`, `users_delete`
5. **Organizers (`organizers`)**: `organizers_apply`, `organizers_manage`, `organizers_approve`
6. **Notifications (`notifications`)**: `notifications_view`, `notifications_manage`
7. **Settings (`settings`)**: `settings_manage` (managing other users' settings)
8. **Analytics (`analytics`)**: `analytics_view`
9. **Permissions (`permissions`)**: `permissions_manage`
10. **Logging & Monitoring (`logging`)**: `error_logs_view`, `error_logs_details`, `error_logs_manage`, `audit_logs_view`, `audit_logs_details`, `audit_logs_manage`

*(Plus virtual `ticket_verify` capability assigned automatically to `ScannerAccess` staff tokens.)*

### 11.3 Admin Endpoints
- **Dashboard Overview:**
  - `GET /api/admin/dashboard-overview`: Platform KPIs, status/role charts, INR-normalized top event revenue, recent admin actions, and system alerts.
- **Event Moderation:**
  - `GET /api/admin/events`: Lists all events with category/organizer/status filters & pagination.
  - `PATCH /api/admin/events/bulk`: Bulk `approve` or `reject` events.
  - `PATCH /api/admin/events/:id/approve`: Approves event.
  - `PATCH /api/admin/events/:id/reject`: Rejects event (`{ reason }`).
- **User & Suspension Appeal Management:**
  - `GET /api/admin/users`: Paginated user directory.
  - `POST /api/admin/users/create-admin`: Strictly Head Admin only; creates a new `admin` account with specified permissions.
  - `PATCH /api/admin/users/bulk-status`: Bulk suspend/restore users (protects self, Head Admin, and equal/higher ranks).
  - `PATCH /api/admin/users/:id/role`: Updates user role (`user`, `organizer`, `admin`) with rank-hierarchy and last-admin guards.
  - `PUT /api/admin/users/:id/settings`: Updates another user's settings.
  - `PATCH /api/admin/users/:id/status`: Toggles account suspension (`{ reason }`), sends email notification, and writes `AuditLog`.
  - `GET /api/admin/suspension-appeals`: Lists accounts with suspension appeals (`?status=pending|approved|rejected`) + counts.
  - `PATCH /api/admin/users/:id/appeal`: Approves (restoring account) or rejects a suspension appeal (`{ action: "approve" | "reject", adminNote }`).
- **Organizers & Applications:**
  - `GET /api/admin/organizers`: Lists approved organizers.
  - `GET /api/admin/organizers/applications`: Lists organizer applications (`?status=pending|approved|rejected`).
  - `PATCH /api/admin/organizers/applications/:id/approve`: Approves organizer and grants full organizer permissions.
  - `PATCH /api/admin/organizers/applications/:id/reject`: Rejects organizer application (`{ reason }`).
- **Permissions Management:**
  - `GET /api/admin/permissions`: Returns `PERMISSION_DOMAINS`, shared `user` role permissions, and per-account permissions for organizers & admins.
  - `PATCH /api/admin/permissions` / `PATCH /api/admin/permissions/role/user`: Updates shared `user` role permissions.
  - `PATCH /api/admin/permissions/account/:userId`: Updates per-account permissions for an `organizer` or `admin` (cannot modify own permissions or Head Admin).
- **Attendees:**
  - `GET /api/admin/attendees`: Platform-wide attendee directory with search and revenue stats.
- **Audit Logs:**
  - `GET /api/admin/audit-logs`: Paginated (`limit <= 50`), filterable immutable audit trail (`action`, `resource`, `status`, `marked`, `dateFrom`, `dateTo`, `search`).
  - `GET /api/admin/audit-logs/:id`: Single audit log record.
  - `PATCH /api/admin/audit-logs/:id/mark`: Marks/unmarks an audit log to preserve it during log cleanup.
- **Website / Platform Settings & Log Cleanup:**
  - `GET /api/admin/settings`: Returns `PlatformSettings`, Razorpay/Stripe availability, and Google OAuth configuration state.
  - `PUT /api/admin/settings`: Updates `googleAuthEnabled`, `paymentPlatform`, `razorpayMode`, `stripeMode`, `enabledPaymentMethods`, `errorLogRetentionDays`, `auditLogRetentionDays`, and `autoCleanLogsEnabled`.
  - `GET /api/admin/logs/cleanup-preview`: Previews count of unmarked expired logs eligible for deletion and marked logs that will be preserved.
  - `POST /api/admin/logs/cleanup`: Executes confirmed cleanup (`{ target: "error" | "audit" | "both", errorRetentionDays, auditRetentionDays }`).

---

## 12. Categories, Venues, Analytics, Upload, Errors, Currency & Translations

### 12.1 Categories (`/api/categories`)
- `GET /api/categories`: Optional-auth; returns active global categories plus caller's own organizer/event-scoped categories.
- `GET /api/categories/:id`: Optional-auth; single category details.
- `POST /api/categories`: Requires `categories_create`. Creates global (admin) or organizer-scoped custom category.
- `PATCH /api/categories/:id/review`: Requires `categories_manage`. Approves custom category globally or keeps it scoped.
- `PUT /api/categories/:id`: Requires `categories_edit`.
- `DELETE /api/categories/:id`: Requires `categories_delete`.

### 12.2 Venues (`/api/venues`)
- `POST /api/venues`: Requires `events_create`, `events_edit`, or `events_manage`. Registers a reusable venue.
- `GET /api/venues/mine`: Lists caller's saved venues.
- `PUT /api/venues/:id`: Updates a saved venue.
- `DELETE /api/venues/:id`: Archives/removes a venue.

### 12.3 Analytics (`/api/analytics`)
- `GET /api/analytics`: Protected + `reportsRateLimiter` (20 / min). Enforces `analytics_view` (except `headAdmin`). Query params: `timeFrame` (`7d` | `30d` | `90d` | `1y`), `eventId`, `refresh` (`"true"`). Computes and caches role-aware `AnalyticsSnapshot` metrics, trends, top events, top categories, and recent activity.

### 12.4 Upload (`/api/upload`)
- `POST /api/upload/image`: Protected + `uploadRateLimiter` (15 / 10 min). Multipart `image` field (`?folder=avatars|events|...`). Deduplicates avatar uploads via SHA-256 hash against `profile.avatarHistory`; uploads to Cloudinary or falls back to `/uploads/<filename>`.
- `DELETE /api/upload/image`: Protected. Deletes an uploaded image from Cloudinary or local disk.

### 12.5 Error Logs (`/api/errors`)
- `GET /api/errors`: Requires `error_logs_view`. Paginated (`limit <= 50`), filterable by `status` (`pending`, `in_progress`, `resolved`), `severity`, `marked`, `dateFrom`, `dateTo`, `search`.
- `GET /api/errors/:id`: Requires `error_logs_details`. Returns sanitized error details & stack trace.
- `PATCH /api/errors/:id/status`: Requires `error_logs_manage`. Updates 3-state status (`pending`, `in_progress`, `resolved`).
- `PATCH /api/errors/:id/resolve`: Requires `error_logs_manage`. Marks error as resolved.
- `PATCH /api/errors/:id/mark`: Requires `error_logs_manage`. Marks/unmarks error log for cleanup preservation.

### 12.6 Currency (`/api/currency`)
- `GET /api/currency/rates`: Public (`?force=true` refreshes cache). Returns USD-relative exchange rates with 24-hour cache and deterministic fallback rates.

### 12.7 Translations (`/api/translations`)
- `POST /api/translations/translate`: Public. Translates single `text` or up to 30 `texts` from `sourceLang` to `targetLang`.
- `GET /api/translations/bundle/:lang`: Public. Returns dynamic translation provider metadata (`libretranslate` if configured, `mymemory`, `lingva`).
- `POST /api/translations/bundle`: Public. Batch-translates a `{ [i18nKey]: englishText }` dictionary into `targetLang`.
