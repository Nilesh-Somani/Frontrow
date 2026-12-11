# Database Design & Data Dictionary

This document details the MongoDB data architecture, all 19 Mongoose models plus the inline `RateLimitRecord` TTL schema, relationships, indexing strategies, and atomic concurrency guarantees implemented in Frontrow.

For the full Entity-Relationship (ER) diagram across all collections, see [docs/ARCHITECTURE_DIAGRAMS.md](ARCHITECTURE_DIAGRAMS.md).

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    USER ||--o{ EVENT : "organizes"
    USER ||--o| EVENT_DRAFT : "autosaves"
    USER ||--o{ BOOKING : "places"
    USER ||--o{ BOOKING_INTENT : "initiates"
    USER ||--o{ PAYMENT : "settles"
    USER ||--o| ORGANIZER_PAYOUT : "receives_payouts"
    USER ||--o{ SCANNER_ACCESS : "manages_gate_staff"
    USER ||--o{ VENUE : "registers"
    USER ||--o{ ADDRESS : "saves"
    USER ||--o{ EVENT_WAITLIST : "queues"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o| NEWSLETTER_SUBSCRIBER : "subscribes"
    USER ||--o{ ANALYTICS_SNAPSHOT : "caches"
    USER ||--o{ AUDIT_LOG : "triggers"
    EVENT ||--o{ BOOKING : "contains"
    EVENT ||--o{ EVENT_WAITLIST : "queues"
    EVENT }|--o{ CATEGORY : "categorized_by"
    EVENT }|--o| VENUE : "located_at"
    BOOKING ||--o| PAYMENT : "settled_via"
    ROLE_PERMISSION ||--o{ USER : "governs_user_role"
```

---

## 2. Mongoose Models (19 Collections) & TTL Schema

### 2.1 `User` (`server/src/models/User.js`)
Stores authenticated accounts across attendees, organizers, admins, and the singleton Head Admin.

| Field | Type | Required | Unique | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Yes | Primary user identifier |
| `email` | `String` | Yes | Yes | Trimmed, lowercased user email |
| `userId` | `String` | Yes | Yes | Normalized username handle (3–40 chars) |
| `password` | `String` | Yes | No | `bcryptjs` hashed password |
| `role` | `String` | Yes | No | Enum: `user`, `organizer`, `admin`, `headAdmin` (default: `user`). Unique partial index enforces singleton `headAdmin`. |
| `oauth` | `Object` | No | No | `{ googleId (sparse index), googleEmail, providers: ["google"], pendingGoogleOtpHash, pendingGoogleOtpExpires }` |
| `privacy` | `Object` | No | No | `{ isProfilePublic, showEmail, showPhone, profileVisibility: { avatar, displayName, bio, email, phone, location, website, dateOfBirth, businessName, businessBio, businessWebsite, businessLocation, businessEmail, businessPhone, eventTypes } }` |
| `permissions` | `Object` | No | No | Per-account granular permission overrides for `organizer` and `admin` roles (cleared for `user` and `headAdmin`) |
| `profileStatus` | `String` | No | No | Enum: `incomplete`, `completed` |
| `profile` | `Object` | Yes | No | `{ firstName, middleName, lastName, phone, dateOfBirth, avatar, avatarHistory[], bio, website, address }` |
| `organizerProfile` | `Object` | Cond. | No | Present only when `role === "organizer"`: `personalInfo`, `businessInfo`, `venueInfo`, `eventTypes`, `experience`, `documents`, `payoutPreferences`, `isCompleted`, `incompleteDeadlineAt` (+10 days), `status` (`pending` \| `approved` \| `rejected`) |
| `organizerApplicationDraft` | `Mixed` | No | No | Partial saved organizer onboarding form state |
| `savedEvents` | `[ObjectId]` | No | No | Bookmarked `Event` references |
| `sessions` | `[SessionSchema]` | No | No | Tracked active sessions (`sessionId`, `tokenHash`, `ip`, `userAgent`, `browser`, `os`, `device`, `createdAt`, `lastActive`, `expiresAt`, `isRevoked`) |
| `settings` | `Object` | No | No | `billing`, `addresses[]` (labeled saved addresses), `notifications` (`overall`, `inApp`, `email`, `sms`, `push`), `preferences` (`language`, `currency`, `timezone`, `theme`, `dateFormat`, `numberFormat`) |
| `security` | `Object` | No | No | `twoFactorEnabled`, `twoFactorSecret`, `temp2FASecret`, `passwordHistory[]`, `accountDeleted`, `deletedAt`, `suspensionReason`, `suspendedAt`, `suspendedBy`, `currentChallenge`, **`passkeys[]`** (`credentialID`, `credentialPublicKey`, `counter`, `transports[]`, `name`, `createdAt`, `lastUsedAt`), **`suspensionAppeal`** (`status`: `none` \| `pending` \| `approved` \| `rejected`, `message`, `submittedAt`, `reviewedAt`, `reviewedBy`, `adminNote`) |
| `createdAt` / `updatedAt` | `Date` | Auto | No | Mongoose timestamps |

---

### 2.2 `Event` (`server/src/models/Event.js`)
Represents live, pending, rejected, and soft-deleted events, including multi-tier tickets, reviews, private invitations, and recurring editions.

| Field | Type | Required | Unique | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Yes | Primary event identifier |
| `title` | `String` | Yes | No | Public event headline (max 150 chars) |
| `slug` | `String` | Auto | Yes (sparse) | SEO slug auto-generated from `title` with collision suffix |
| `description` | `String` | Yes | No | Event description (max 5000 chars) |
| `categories` | `[ObjectId]` | No | No | References to `Category` |
| `tags` | `[String]` | No | No | Searchable tags |
| `eventType` | `String` | No | No | Enum: `public`, `private` (default: `public`) |
| `date` | `Date` | Yes | No | Scheduled event date |
| `startTime` | `String` | No | No | Start time string (default: `10:00 AM`) |
| `durationHours` | `Number` | No | No | Duration in hours |
| `timezone` | `String` | No | No | IANA timezone (default: `Asia/Kolkata`) |
| `startsAt` / `endsAt` | `Date` | No | No | Canonical UTC start and end timestamps |
| `currency` / `originalCurrency` | `String` | No | No | Currency code (default: `INR`) |
| `currencyRateMode` | `String` | No | No | Enum: `live`, `fixed` |
| `lockedExchangeRates` | `Mixed` | No | No | Snapshot exchange rates when `currencyRateMode === "fixed"` |
| `payoutConfig` | `Object` | No | No | Per-event payout preferences (`primaryMethod`, `bank`, `upi`, `payoutSchedule`, `duringEventAdvancePercent`, `platformFeePercent`) |
| `location` | `Object` | No | No | `{ mode: "physical" | "online" | "hybrid", physical: { venueId, venueSnapshot }, online: { platform, joinUrl, accessNotes } }` |
| `images` | `Object` | No | No | `{ cover: { url, alt }, card: { url, alt }, gallery: [{ url, alt }] }` |
| `tickets` | `[TicketSchema]` | Yes | No | Non-empty array of `{ name, price, currency, originalCurrency, quantity, sold }` |
| `capacity` | `Number` | No | No | Overall event capacity ceiling |
| `allowWaitList` | `Boolean` | No | No | Enables FIFO waitlist queue when tiers sell out |
| `highlights` / `schedule` / `policies` | `Array` / `Object` | No | No | Highlights list, `{ time, title }` schedule items, `{ refund, ageLimit, entry }` |
| `rating` / `bookingsCount` / `viewCount` | `Number` | No | No | Aggregate rating (`0`–`5`), total booked tickets, view counter |
| `reviews` | `[ReviewSchema]` | No | No | Embedded attendee reviews (`user`, `booking`, `name`, `rating`, `comment`, `images[]`, `isTakenDown`, `takenDownBy`, `takenDownAt`, `takedownReason`) |
| `invitations` | `[InvitationSchema]` | No | No | Private/email invites (`email`, `user`, `invitedBy`, `status`: `pending` \| `registered` \| `accepted`, `invitedAt`, `token`) |
| `seriesId` / `editionNumber` / `editionLabel` / `parentEvent` | `String`/`Number`/`ObjectId` | No | No | Links recurring editions (`1st Edition`, `2nd Edition`, etc.) |
| `organizer` / `organizerSnapshot` | `ObjectId` / `Object` | Yes | No | Host `User` reference and snapshot (`name`, `bio`, `website`) |
| `approvalStatus` | `String` | No | No | Enum: `pending`, `approved`, `rejected` (default: `pending`) |
| `rejectionMessage` / `approvedAt` | `String` / `Date` | No | No | Moderation metadata |
| `isDeleted` | `Boolean` | No | No | Soft-delete flag (default: `false`) |

---

### 2.3 `EventDraft` (`server/src/models/EventDraft.js`)
Autosaved multi-step event creation wizard draft (1 document per organizer).

| Field | Type | Required | Unique | Description |
| :--- | :--- | :--- | :--- | :--- |
| `organizer` | `ObjectId` | Yes | Yes | Reference to `User` |
| `title`, `description`, `categories`, `tags`, `eventType` | Various | No | No | Basic info & classification fields |
| `date`, `startTime`, `durationHours`, `timezone`, `startsAt`, `endsAt` | Various | No | No | Scheduling draft fields |
| `currency`, `originalCurrency`, `currencyRateMode`, `lockedExchangeRates`, `payoutConfig` | Various | No | No | Currency & payout draft fields |
| `location`, `images`, `tickets`, `capacity`, `allowWaitList`, `highlights`, `schedule`, `policies` | Various | No | No | Location, media, ticket tiers, and content draft state |
| `lastStep` | `Number` | No | No | Last visited wizard step index (default: `0`) |

---

### 2.4 `Booking` (`server/src/models/Booking.js`)
Confirmed, cancelled, or refunded ticket bookings with encrypted QR passes and gate check-in state.

| Field | Type | Required | Unique | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Auto | Yes | Primary booking identifier |
| `user` | `ObjectId` | Yes | No | Buyer `User` reference |
| `event` | `ObjectId` | Yes | No | `Event` reference |
| `organizer` | `ObjectId` | Yes | No | Event organizer `User` reference |
| `ticket` | `Object` | No | No | `{ name, price, quantity }` |
| `attendee` | `Object` | No | No | `{ first_name, last_name, email, phone, billing_address, city, state, zip_code }` |
| `attendanceMode` | `String` | Yes | No | Enum: `physical`, `online`, `hybrid` |
| `amountPaid`, `currency`, `originalAmountPaid`, `originalCurrency`, `currencyRateMode`, `exchangeRateApplied` | `Number` / `String` | No | No | Paid amount and currency snapshot |
| `payment` | `ObjectId` | Cond. | No | Reference to `Payment` (required if `amountPaid > 0`) |
| `qrCode` | `String` | No | No | Data URL PNG of the encrypted QR code |
| `qrToken` | `String` | No | No | AES-256-GCM encrypted payload (`EH1.<iv>.<tag>.<ct>`) |
| `ticketCode` | `String` | No | Yes (sparse) | Human-readable verification code |
| `ticketPdf` | `String` | No | No | Local file path to generated PDF or `.html` ticket |
| `checkIn` | `Object` | No | No | `{ isCheckedIn, checkedInAt, checkedInBy, checkedInByScanner, gateLabel, scanCount, lastScannedAt }` |
| `status` | `String` | No | No | Enum: `confirmed`, `cancelled`, `refunded` (default: `confirmed`) |
| `refundStatus` | `String` | No | No | Enum: `not_applicable`, `none`, `pending`, `processed`, `failed` |
| `historicalSnapshot` | `Object` | No | No | `{ title, date, startTime, locationName, coverImage, capturedAt }` preserved if event is later deleted |

---

### 2.5 `BookingIntent` (`server/src/models/BookingIntent.js`)
Idempotent pre-booking checkout intent created alongside paid orders to prevent duplicate booking fulfillment between client `/verify` and webhooks.

| Field | Type | Description |
| :--- | :--- | :--- |
| `user`, `event`, `organizer` | `ObjectId` | Actor and event references |
| `ticket`, `attendee`, `billingDetails`, `notes` | `Object` / `Mixed` | Selected tier, attendee details, and billing metadata |
| `originalCurrency`, `currencyRateMode`, `exchangeRateApplied`, `attendanceMode` | `String` / `Number` | Currency and attendance snapshot |
| `razorpayOrderId` | `String` | Gateway order or Stripe Checkout session ID (`cs_*`) |
| `paymentGateway`, `gatewayMode`, `paymentMethod` | `String` | `razorpay` \| `stripe`, `test` \| `live`, payment method |
| `status` | `String` | Enum: `created`, `paid`, `booking_created` |

---

### 2.6 `Payment` (`server/src/models/Payment.js`)
Auditable transaction records for Razorpay and Stripe ticket purchases and organizer registration fees.

| Field | Type | Description |
| :--- | :--- | :--- |
| `user`, `event`, `organizer` | `ObjectId` | References |
| `purpose` | `String` | Enum: `event_booking`, `organizer_registration` |
| `applicationData` | `Mixed` | Organizer application snapshot for registration fee payments |
| `razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature` | `String` | Razorpay order/payment IDs & HMAC signature, or Stripe session/payment_intent IDs |
| `amount`, `currency`, `originalAmount`, `originalCurrency`, `currencyRateMode`, `exchangeRateApplied` | `Number` / `String` | Amount in smallest currency subunit (`paise`/`cents`) and major original amount |
| `billingDetails`, `notes`, `gatewayDetails` | `Object` / `Mixed` | Billing address, order notes, card/UPI/bank capture metadata |
| `status` | `String` | Enum: `created`, `paid`, `failed` |
| `paymentMethod` | `String` | Enum: `card`, `upi`, `netbanking`, `wallet`, `emi`, `paylater` |
| `paymentGateway`, `gatewayMode` | `String` | `razorpay` \| `stripe`, `test` \| `live` |
| `refundStatus`, `refundId`, `refundAmount`, `refundReason` | `String` / `Number` | Refund lifecycle tracking (`none`, `pending`, `processed`, `failed`) |

---

### 2.7 `OrganizerPayout` (`server/src/models/OrganizerPayout.js`)
Stores verified payout destination and schedule configuration per organizer (`organizer` unique).
- Fields: `organizer` (`ObjectId`, unique), `razorpayAccountId`, `status` (`pending` \| `verified` \| `rejected`), `primaryMethod` (`bank` \| `upi` \| `razorpay_linked`), `payoutSchedule` (`after_event` \| `during_event` \| `per_booking`), `duringEventAdvancePercent` (10–90), `platformFeePercent` (default `10`), `bank` (`accountHolder`, `accountNumber`, `ifsc`, `bankName`), `upi` (`vpa`, `accountHolder`).

---

### 2.8 `Category` (`server/src/models/Category.js`)
Single-type event categories with global or organizer/event-scoped visibility.
- Fields: `name` (2–40 chars), `slug` (partial unique index on `{ scope: "global" }`), `icon`, `tags[]`, `description`, `priority`, `isActive`, `scope` (`global` \| `organizer` \| `event`), `approvalStatus` (`approved` \| `pending` \| `rejected`), `ownerOrganizer`, `scopedEvent`, `createdBy`.

---

### 2.9 `Venue` (`server/src/models/Venue.js`)
Reusable physical venues managed by organizers (`{ name, address, createdBy }` unique compound index).
- Fields: `name`, `address`, `city`, `state`, `country`, `coordinates` (`lat`, `lng`), `locationAccuracy` (`exact` \| `approximate`), `parking`, `entryNotes`, `venueType`, `capacity`, `costPerDay`, `description`, `createdBy`, `isArchived`.

---

### 2.10 `Address` (`server/src/models/Address.js`)
Standalone user address schema (`user`, `label`, `line1`, `city`, `state`, `zip`, `country`, `isDefault`), alongside `User.settings.addresses[]` for labeled checkout address books.

---

### 2.11 `EventWaitlist` (`server/src/models/EventWaitlist.js`)
FIFO waitlist queue for sold-out event ticket tiers.
- Fields: `event`, `user`, `ticketName`, `quantity` (1–20), `name`, `email`, `position` (min 1), `status` (`waiting` \| `notified` \| `converted` \| `left`), `notifiedAt`, `expiresAt`.
- Partial unique index on `{ event: 1, user: 1, ticketName: 1 }` where `status` is `waiting` or `notified`.

---

### 2.12 `Notification` (`server/src/models/Notification.js`)
Persistent user alerts delivered in real time over SSE (`/api/notifications/stream`).
- Fields: `recipient`, `sender`, `type` (`booking_created`, `booking_confirmed`, `booking_cancelled`, `event_created`, `event_updated`, `event_cancelled`, `event_approved`, `event_rejected`, `event_invitation`, `event_review`, `category_proposed`, `category_reviewed`, `organizer_applied`, `organizer_approved`, `organizer_rejected`, `organizer_profile_incomplete`, `ticket_status_changed`, `announcement`, `system`), `title`, `message`, `data` (`Mixed`), `action` (`{ type: "none" | "internal-navigation", destination }`), `isRead`, `readAt`.

---

### 2.13 `NewsletterSubscriber` (`server/src/models/NewsletterSubscriber.js`)
Email subscriptions for guests and authenticated users with cryptographic 1-click unsubscribe tokens.
- Fields: `email` (unique), `user` (`ObjectId`), `status` (`subscribed` \| `unsubscribed`), `source` (`home_page` \| `account_settings` \| `registration` \| `api`), `preferences` (`eventAnnouncements`, `earlyBirdOffers`, `weeklyDigest`), `unsubscribeToken` (unique hex token), `subscribedAt`, `unsubscribedAt`.

---

### 2.14 `RolePermission` (`server/src/models/RolePermission.js`)
Stores the shared role-level permissions matrix for standard `user` accounts (`role: "user"`, unique). `organizer` and `admin` permissions are stored per-account on `User.permissions`, while `headAdmin` holds implicit unchangeable full permissions.

---

### 2.15 `ScannerAccess` (`server/src/models/ScannerAccess.js`)
Dedicated gate scanner staff credentials intentionally separated from `User` so temporary/permanent gate staff are never counted in user metrics and only hold `ticket_verify` permission.
- Fields: `organizer` (`ObjectId`), `name`, `gateLabel`, `accessCode` (unique, lowercase), `passcodeHash` (`select: false`), `scope` (`temporary` \| `permanent`), `event` (`ObjectId`, used for temporary event-scoped passes), `expiresAt`, `isActive`, `revokedAt`, `lastUsedAt`, `scanCount`.

---

### 2.16 `AnalyticsSnapshot` (`server/src/models/AnalyticsSnapshot.js`)
Cached analytics rollups (2-minute TTL) scoped by `owner`, `role` (`user`, `organizer`, `admin`, `headAdmin`), `timeFrame` (`7d`, `30d`, `90d`, `1y`), and optional `eventId`.
- Fields: `metrics` (`totalRevenue`, `totalBookings`, `activeEvents`, `conversionRate`, `eventsJoined`, `eventsCreated`, `totalUsers`, `totalEvents`, `upcomingEvents`, `ticketsPurchased`, `totalSpent`), `trends[]`, `topEvents[]`, `topCategories[]`, `recentActivity[]`, `comparison` (`bookingsChange`, `revenueChange`), `lastCalculatedAt`.

---

### 2.17 `AuditLog` (`server/src/models/AuditLog.js`)
Immutable activity ledger tracking auth, booking, payment, event, and admin actions with log-cleanup preservation flags.
- Fields: `userId`, `action` (`AUTH_LOGIN`, `AUTH_LOGOUT`, `AUTH_REGISTER`, `EVENT_CREATE`, `EVENT_UPDATE`, `EVENT_DELETE`, `EVENT_APPROVE`, `EVENT_REJECT`, `BOOKING_CREATE`, `PAYMENT_VERIFY`, `USER_PROFILE_UPDATE`, `USER_PASSWORD_CHANGE`, `ADMIN_ACTION`, `ROLE_CHANGE`, `update`, `UNKNOWN`, `GENERAL_REQUEST`), `resource` (`User`, `Event`, `Booking`, `Payment`, `Admin`, `Category`, `Venue`, `Notification`, `Settings`, `System`, `system`, `Unknown`), `resourceId`, `description`, `status`, `details` (`Map<String>`), `ipAddress`, `userAgent`, `statusCode`, `success`, `errorMessage`, `isMarked`, `markedBy`, `markedAt`.

---

### 2.18 `ErrorLog` (`server/src/models/ErrorLog.js`)
Structured server/application error logs with 3-state resolution workflow and cleanup preservation flags.
- Fields: `message`, `statusCode`, `stack`, `route`, `method`, `controller`, `service`, `user` (`id`, `role`, `email`), `request` (`body`, `params`, `query` — sanitized), `environment`, `severity` (`error` \| `warn` \| `info` \| `fatal`), `status` (`pending` \| `in_progress` \| `resolved`), `isResolved` (synced via pre-validate hook), `resolvedBy`, `resolvedAt`, `isMarked`, `markedBy`, `markedAt`.

---

### 2.19 `PlatformSettings` (`server/src/models/PlatformSettings.js`)
Singleton configuration document (`key: "global"`, unique) for platform-wide toggles and retention policies.
- Fields: `key`, `googleAuthEnabled`, `paymentPlatform` (`razorpay` \| `stripe` \| `both`), `razorpayMode` (`test` \| `live`), `stripeMode` (`test` \| `live`), `enabledPaymentMethods` (`card`, `upi`, `netbanking`, `wallet`, `emi`, `paylater`), `errorLogRetentionDays` (7–365, default `30`), `auditLogRetentionDays` (7–365, default `30`), `autoCleanLogsEnabled`, `lastLogCleanupAt`, `lastLogCleanupSummary`, `updatedBy`.

---

### 2.20 Inline `RateLimitRecord` TTL Schema (`server/src/middleware/securityGateway.middleware.js`)
Distributed rate-limiting record stored in MongoDB with automatic TTL expiration across horizontal instances:
- Fields: `key` (`String`, unique), `hits` (`Number`), `blockedUntil` (`Date`), `expireAt` (`Date`, indexed with `expireAfterSeconds: 0`).

---

## 3. Key Database Indexes

```javascript
// User
User.index({ role: 1 }, { unique: true, partialFilterExpression: { role: "headAdmin" }, name: "unique_singleton_headAdmin" });

// Event
Event.index({ title: "text", description: "text" });
Event.index({ date: 1, approvalStatus: 1, eventType: 1 });
Event.index({ bookingsCount: -1, viewCount: -1 });
Event.index({ tags: 1 });
Event.index({ categories: 1 });

// Booking
Booking.index({ user: 1, status: 1, createdAt: -1 });
Booking.index({ organizer: 1, createdAt: -1 });
Booking.index({ event: 1 });

// Payment
Payment.index({ razorpayOrderId: 1 });
Payment.index({ razorpayPaymentId: 1 });

// ScannerAccess
ScannerAccess.index({ organizer: 1, scope: 1, isActive: 1 });
ScannerAccess.index({ event: 1, isActive: 1 });

// EventWaitlist
EventWaitlist.index({ event: 1, ticketName: 1, status: 1, position: 1 });
EventWaitlist.index({ event: 1, user: 1, ticketName: 1 }, { unique: true, partialFilterExpression: { status: { $in: ["waiting", "notified"] } } });

// Notification, AuditLog, ErrorLog, RateLimitRecord
Notification.index({ recipient: 1, isRead: 1, createdAt: -1 });
AuditLog.index({ userId: 1, createdAt: -1 });
AuditLog.index({ isMarked: 1, createdAt: -1 });
ErrorLog.index({ status: 1, createdAt: -1 });
RateLimitRecord.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
```

---

## 4. Concurrency & Atomicity Strategies

### Overbooking Guard (`reserveEventTicketsAtomically`)
Capacity reservations use atomic array-filtered updates (`$elemMatch` + `arrayFilters` + `$inc`) directly in MongoDB to prevent race conditions during concurrent ticket checkouts:

```javascript
const updatedEvent = await Event.findOneAndUpdate(
  {
    _id: eventId,
    isDeleted: false,
    tickets: {
      $elemMatch: {
        name: ticketName,
        sold: { $lte: maxAllowedSold }
      }
    }
  },
  {
    $inc: {
      "tickets.$[t].sold": qty,
      bookingsCount: qty
    }
  },
  {
    new: true,
    arrayFilters: [{ "t.name": ticketName, "t.sold": { $lte: maxAllowedSold } }]
  }
);
```

### Cancellation Rollback & Waitlist Promotion
When a booking is cancelled (`PATCH /api/bookings/:id/cancel`), `Booking.findOneAndUpdate` atomically transitions `status: "confirmed"` to `"cancelled"`, restores `tickets.$.sold` and `bookingsCount` via `$inc: -qty` (clamped at `>= 0`), and calls `promoteWaitlistForTicket()` to notify the next FIFO waitlist entrants.
