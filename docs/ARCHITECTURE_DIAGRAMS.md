# Frontrow — Architecture & Design Diagrams

> **Platform:** Frontrow (Online Event Booking and Management)  
> **Scope:** System Architecture, Entity-Relationship Model (19 Mongoose Models + `RateLimitRecord`), Role-Based Use Cases, Level 0 & Level 1 Data Flow Diagrams, and Dual-Gateway Booking Sequence Flow.

---

## Table of Contents
1. [System Architecture Diagram](#1-system-architecture-diagram)
2. [Entity-Relationship (ER) Diagram](#2-entity-relationship-er-diagram)
3. [Use Case Diagram](#3-use-case-diagram)
4. [Data Flow Diagram — Level 0 (Context)](#4-data-flow-diagram--level-0-context)
5. [Data Flow Diagram — Level 1 (Core Subsystems)](#5-data-flow-diagram--level-1-core-subsystems)
6. [Ticket Booking & Confirmation Sequence Diagram](#6-ticket-booking--confirmation-sequence-diagram)

---

## 1. System Architecture Diagram

![System Architecture Diagram](assets/system-architecture.png)

```mermaid
flowchart TB
    subgraph ClientLayer["Client Layer (React 19 + Rolldown Vite)"]
        direction LR
        ReactUI["React 19 + Tailwind CSS<br/>React Router v6 + Redux Toolkit"]
        AxiosClient["Axios API Client<br/>JWT · Session ID · 429 Retry-After"]
        RealtimeHook["SSE (useNotifications)<br/>& WebRTC P2P Signaling"]
        ClientSec["@simplewebauthn/browser (Passkeys)<br/>& jsQR Gate Scanner"]
    end

    subgraph ServerLayer["Server Layer (Node.js ESM + Express — server/src/app.js & server.js)"]
        direction TB
        subgraph GatewayPipe["Security Gateway, Audit & RBAC Pipeline"]
            direction LR
            SecGW["SecurityGateway<br/>abusiveScanningDetector · prototypePollutionGuard<br/>resourceBoundGuard · generalApiLimiter"]
            AuditMW["auditLogger<br/>Non-blocking Request Audit"]
            AuthRBAC["Auth & RBAC<br/>protect · optionalAuth<br/>requirePermission · role.middleware"]
        end

        subgraph ExpressRoutes["16 Express API Route Groups (/api/*)"]
            direction LR
            RoutesIdentity["Identity & Account<br/>/api/auth · /api/users"]
            RoutesCatalog["Events & Catalog<br/>/api/events · /api/event-draft<br/>/api/venues · /api/categories"]
            RoutesCommerce["Booking, Pay & Gate<br/>/api/bookings · /api/payments<br/>/api/scanners · /api/upload"]
            RoutesPlatform["Admin, Ops & Utility<br/>/api/admin · /api/analytics · /api/errors<br/>/api/notifications · /api/currency · /api/translations"]
        end

        subgraph AppCore["Services & Core Utilities"]
            direction LR
            Services["Services<br/>analytics · bookingEmail · currency<br/>geocoding · logCleanup · notification · translation"]
            Utils["Utils<br/>generateTicketPdf · ticketCrypto · billingCrypto<br/>authSession · totp · sendEmail"]
        end
    end

    subgraph DataExternal["Data & External Services Layer"]
        direction LR
        MongoDB[("MongoDB Atlas<br/>19 Models + RateLimitRecord")]
        Cloudinary["Cloudinary CDN<br/>Images & Application Docs"]
        PayGateways["Razorpay & Stripe<br/>Test / Live + Webhooks"]
        GoogleOAuth["Google OAuth 2.0<br/>SSO & Account Linking"]
        SMTP["HTTPS Email APIs (SendGrid/Brevo/Resend)<br/>+ SMTP (Nodemailer) · Tickets, OTPs & Alerts"]
        Puppeteer["Headless Chromium (Puppeteer)<br/>PDF Ticket Renderer"]
        ExtAPIs["External APIs<br/>LibreTranslate · Exchange Rate · Geocoding"]
    end

    ReactUI --> AxiosClient
    ReactUI --> RealtimeHook
    ReactUI --> ClientSec

    AxiosClient -->|"HTTPS / REST JSON"| SecGW
    ClientSec -->|"WebAuthn / QR Token"| SecGW
    RealtimeHook <-->|"GET /api/notifications/stream & POST /signal"| AuthRBAC

    SecGW --> AuditMW --> AuthRBAC
    AuthRBAC --> RoutesIdentity
    AuthRBAC --> RoutesCatalog
    AuthRBAC --> RoutesCommerce
    AuthRBAC --> RoutesPlatform

    RoutesIdentity --> Services
    RoutesCatalog --> Services
    RoutesCommerce --> Services
    RoutesPlatform --> Services

    RoutesIdentity --> Utils
    RoutesCommerce --> Utils
    Services --> Utils

    SecGW <-->|"TTL Counters"| MongoDB
    AuditMW -->|"AuditLog"| MongoDB
    Services <-->|"Mongoose ODM"| MongoDB
    RoutesCatalog -->|"Upload Stream"| Cloudinary
    RoutesCommerce -->|"Multer / CDN"| Cloudinary
    RoutesCommerce <-->|"Orders / Checkout / HMAC"| PayGateways
    RoutesIdentity <-->|"OAuth Code & Profile"| GoogleOAuth
    Utils -->|"TLS Email"| SMTP
    Utils -->|"HTML -> A4 PDF"| Puppeteer
    Services <-->|"REST Calls"| ExtAPIs

    classDef client fill:#eef2ff,stroke:#4f46e5,stroke-width:1.5px,color:#1e1b4b;
    classDef gateway fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f;
    classDef route fill:#f3e8ff,stroke:#7c3aed,stroke-width:1.5px,color:#3b0764;
    classDef core fill:#ecfdf5,stroke:#059669,stroke-width:1.5px,color:#064e3b;
    classDef external fill:#f1f5f9,stroke:#475569,stroke-width:1.5px,color:#0f172a;

    class ReactUI,AxiosClient,RealtimeHook,ClientSec client;
    class SecGW,AuditMW,AuthRBAC gateway;
    class RoutesIdentity,RoutesCatalog,RoutesCommerce,RoutesPlatform route;
    class Services,Utils core;
    class MongoDB,Cloudinary,PayGateways,GoogleOAuth,SMTP,Puppeteer,ExtAPIs external;
```

---

## 2. Entity-Relationship (ER) Diagram

Covers all **19 Mongoose models** (`User`, `Event`, `EventDraft`, `Booking`, `BookingIntent`, `Payment`, `OrganizerPayout`, `Category`, `Venue`, `Address`, `EventWaitlist`, `Notification`, `NewsletterSubscriber`, `RolePermission`, `ScannerAccess`, `AnalyticsSnapshot`, `AuditLog`, `ErrorLog`, `PlatformSettings`) plus the distributed **`RateLimitRecord`** TTL model defined in `securityGateway.middleware.js`.

![Entity-Relationship Diagram](assets/er-diagram.png)

```mermaid
erDiagram
    direction LR
    USER ||--o{ EVENT : "organizes"
    USER ||--o| EVENT_DRAFT : "autosaves"
    USER }o--o{ EVENT : "savedEvents"
    USER ||--o{ BOOKING : "books_or_hosts"
    USER ||--o{ BOOKING_INTENT : "initiates"
    USER ||--o{ PAYMENT : "pays"
    USER ||--o| ORGANIZER_PAYOUT : "payout_profile"
    USER ||--o{ ADDRESS : "owns"
    USER ||--o{ VENUE : "creates"
    USER ||--o{ CATEGORY : "owns_or_creates"
    USER ||--o{ EVENT_WAITLIST : "joins"
    USER ||--o{ NOTIFICATION : "receives_sends"
    USER ||--o| NEWSLETTER_SUBSCRIBER : "subscribes"
    USER ||--o{ SCANNER_ACCESS : "provisions"
    USER ||--o{ ANALYTICS_SNAPSHOT : "owns"
    USER ||--o{ AUDIT_LOG : "triggers_marks"
    USER ||--o{ ERROR_LOG : "hits_resolves"
    USER ||--o{ PLATFORM_SETTINGS : "updates"
    ROLE_PERMISSION ||--o{ USER : "governs_user_role"

    EVENT }o--o{ CATEGORY : "categorized_by"
    EVENT }o--o| VENUE : "hosted_at"
    EVENT ||--o{ EVENT : "parentEvent"
    EVENT ||--o{ BOOKING : "contains"
    EVENT ||--o{ BOOKING_INTENT : "targets"
    EVENT ||--o{ PAYMENT : "paid_for"
    EVENT ||--o{ EVENT_WAITLIST : "waitlists"
    EVENT ||--o{ SCANNER_ACCESS : "scopes"
    EVENT ||--o{ ANALYTICS_SNAPSHOT : "measured_by"

    EVENT_DRAFT }o--o{ CATEGORY : "categories"
    CATEGORY }o--o| EVENT : "scopedEvent"
    PAYMENT ||--o| BOOKING : "settles"
    SCANNER_ACCESS ||--o{ BOOKING : "checks_in"

    USER {
        ObjectId _id PK
        string email UK
        string userId UK
        string password
        string role "user|organizer|admin|headAdmin"
        string profileStatus "incomplete|completed"
        object oauth "googleId, googleEmail, providers"
        object profile "firstName, lastName, avatarHistory"
        object organizerProfile "businessInfo, venueInfo, documents, status"
        object privacy "isProfilePublic, showEmail, showPhone"
        object permissions "per-account RBAC flags"
        array sessions "sessionId, tokenHash, isRevoked"
        object settings "billing, addresses, notifications, preferences"
        object security "twoFactor, passkeys, suspensionAppeal"
        ObjectIdArray savedEvents FK
    }

    EVENT {
        ObjectId _id PK
        string title
        string slug UK
        string eventType "public|private"
        date date
        string currency "INR|USD|..."
        string currencyRateMode "live|fixed"
        object location "mode, physical.venueId FK, online"
        array tickets "name, price, quantity, sold"
        number capacity
        boolean allowWaitList
        array reviews "user FK, booking FK, rating, isTakenDown"
        array invitations "email, user FK, invitedBy FK, status"
        string seriesId
        number editionNumber
        ObjectId parentEvent FK
        ObjectId organizer FK
        ObjectIdArray categories FK
        object payoutConfig "primaryMethod, payoutSchedule"
        string approvalStatus "pending|approved|rejected"
        boolean isDeleted
    }

    EVENT_DRAFT {
        ObjectId _id PK
        ObjectId organizer FK,UK
        string title
        ObjectIdArray categories FK
        string eventType "public|private"
        date date
        object location "mode, venueSnapshot, online"
        array tickets "name, price, quantity"
        number lastStep
    }

    BOOKING {
        ObjectId _id PK
        ObjectId user FK
        ObjectId event FK
        ObjectId organizer FK
        ObjectId payment FK
        string ticketCode UK
        object ticket "name, price, quantity"
        object attendee "first_name, last_name, email, phone"
        string attendanceMode "physical|online|hybrid"
        number amountPaid
        string currency
        string qrToken "AES-256-GCM EH1"
        string ticketPdf
        object checkIn "isCheckedIn, checkedInBy FK, checkedInByScanner FK, scanCount"
        string status "confirmed|cancelled|refunded"
        string refundStatus
        object historicalSnapshot
    }

    BOOKING_INTENT {
        ObjectId _id PK
        ObjectId user FK
        ObjectId event FK
        ObjectId organizer FK
        string razorpayOrderId
        string paymentGateway "razorpay|stripe"
        string gatewayMode "test|live"
        string paymentMethod
        string attendanceMode "physical|online|hybrid"
        object ticket "name, price, currency, quantity"
        object billingDetails
        string status "created|paid|booking_created"
    }

    PAYMENT {
        ObjectId _id PK
        ObjectId user FK
        ObjectId event FK
        ObjectId organizer FK
        string purpose "event_booking|organizer_registration"
        string razorpayOrderId
        string razorpayPaymentId
        string razorpaySignature
        number amount
        string currency
        string paymentGateway "razorpay|stripe"
        string gatewayMode "test|live"
        string paymentMethod
        object billingDetails
        object gatewayDetails
        string status "created|paid|failed"
        string refundStatus
    }

    ORGANIZER_PAYOUT {
        ObjectId _id PK
        ObjectId organizer FK,UK
        string razorpayAccountId
        string status "pending|verified|rejected"
        string primaryMethod "bank|upi|razorpay_linked"
        string payoutSchedule "after_event|during_event|per_booking"
        number duringEventAdvancePercent
        number platformFeePercent
        object bank
        object upi
    }

    CATEGORY {
        ObjectId _id PK
        string name
        string slug UK
        string scope "global|organizer|event"
        string approvalStatus "approved|pending|rejected"
        ObjectId ownerOrganizer FK
        ObjectId scopedEvent FK
        ObjectId createdBy FK
        number priority
        boolean isActive
    }

    VENUE {
        ObjectId _id PK
        string name
        string address
        string city
        string state
        string country
        object coordinates "lat, lng"
        string locationAccuracy "exact|approximate"
        number capacity
        number costPerDay
        ObjectId createdBy FK
        boolean isArchived
    }

    ADDRESS {
        ObjectId _id PK
        ObjectId user FK
        string label
        string line1
        string city
        string state
        string zip
        string country
        boolean isDefault
    }

    EVENT_WAITLIST {
        ObjectId _id PK
        ObjectId event FK
        ObjectId user FK
        string ticketName
        number quantity
        number position
        string status "waiting|notified|converted|left"
        date notifiedAt
        date expiresAt
    }

    NOTIFICATION {
        ObjectId _id PK
        ObjectId recipient FK
        ObjectId sender FK
        string type "19 types"
        string title
        string message
        mixed data
        object action "type, destination"
        boolean isRead
        date readAt
    }

    NEWSLETTER_SUBSCRIBER {
        ObjectId _id PK
        string email UK
        ObjectId user FK
        string status "subscribed|unsubscribed"
        string source
        object preferences
        string unsubscribeToken UK
    }

    ROLE_PERMISSION {
        ObjectId _id PK
        string role UK
        boolean system
        mixed permissions "35 keys / 10 domains"
    }

    SCANNER_ACCESS {
        ObjectId _id PK
        ObjectId organizer FK
        ObjectId event FK
        string name
        string gateLabel
        string accessCode UK
        string passcodeHash
        string scope "temporary|permanent"
        date expiresAt
        boolean isActive
        number scanCount
    }

    ANALYTICS_SNAPSHOT {
        ObjectId _id PK
        string role "user|organizer|admin|headAdmin"
        ObjectId owner FK
        ObjectId eventId FK
        string timeFrame "7d|30d|90d|1y"
        object metrics
        array trends
        array topEvents
        array topCategories
        object comparison
    }

    AUDIT_LOG {
        ObjectId _id PK
        ObjectId userId FK
        string action
        string resource
        ObjectId resourceId
        string ipAddress
        number statusCode
        boolean success
        boolean isMarked
        ObjectId markedBy FK
    }

    ERROR_LOG {
        ObjectId _id PK
        string message
        number statusCode
        string route
        string method
        string severity "error|warn|info|fatal"
        string status "pending|in_progress|resolved"
        object user "id FK, role, email"
        boolean isResolved
        ObjectId resolvedBy FK
        boolean isMarked
        ObjectId markedBy FK
    }

    PLATFORM_SETTINGS {
        ObjectId _id PK
        string key UK
        boolean googleAuthEnabled
        string paymentPlatform "razorpay|stripe|both"
        string razorpayMode "test|live"
        string stripeMode "test|live"
        object enabledPaymentMethods
        number errorLogRetentionDays
        number auditLogRetentionDays
        boolean autoCleanLogsEnabled
        ObjectId updatedBy FK
    }

    RATE_LIMIT_RECORD {
        ObjectId _id PK
        string key UK
        number hits
        date blockedUntil
        date expireAt "MongoDB TTL index"
    }
```

---

## 3. Use Case Diagram

![Use Case Diagram](assets/use-case-diagram.png)

```mermaid
flowchart LR
    subgraph Actors["Platform Actors"]
        direction TB
        Guest["Guest Visitor"]
        Attendee["Attendee (user)"]
        Organizer["Organizer (organizer)"]
        GateStaff["Gate Staff (scanner)"]
        Admin["Admin / Head Admin"]
    end

    subgraph SystemBoundary["Frontrow Event Platform — Core Use Cases"]
        direction TB

        subgraph PublicAuth["Discovery, Identity & Recovery"]
            UC_Discover(["Event Discovery, Search & Semantic Filters"])
            UC_Newsletter(["Newsletter Subscribe / 1-Click Unsubscribe"])
            UC_Auth(["Register, Login, Google OAuth 2.0, Passkeys & 2FA"])
            UC_Appeal(["View Suspension Reason & Submit Recovery Appeal"])
        end

        subgraph AttendeeFlows["Booking, Tickets & Participation"]
            UC_Checkout(["Free ($0), Razorpay & Stripe Ticket Checkout"])
            UC_Waitlist(["Join Ticket Waitlist & Submit Event Reviews"])
            UC_Ticket(["View Encrypted QR Pass & Download PDF Ticket"])
            UC_Cancel(["Cancel Booking & Trigger Refund / Stock Restoral"])
            UC_OrgApply(["Submit Paid Organizer Onboarding Application"])
        end

        subgraph OrganizerFlows["Event Hosting, Venues & Gate Setup"]
            UC_Events(["Create Events, Auto-Save Drafts, Editions & Private Invites"])
            UC_Venues(["Manage Multi-Venues (Geocoded) & Scoped Categories"])
            UC_OrgOps(["Manage Scanners, Attendees, Payouts & Analytics"])
        end

        subgraph ScannerFlows["Event Entry Verification"]
            UC_Gate(["Scan Encrypted QR / Ticket Code & Check-In Attendee"])
        end

        subgraph AdminFlows["Moderation, Governance & Observability"]
            UC_Moderate(["Moderate Events, Categories, Organizers & Review Takedowns"])
            UC_RBAC(["Configure 10-Domain RBAC Matrix & Create Admin Accounts"])
            UC_Logs(["Inspect Audit & Error Logs, Mark & Run Log Cleanup"])
            UC_Platform(["Configure Platform Settings & Review Suspension Appeals"])
        end
    end

    Guest --> UC_Discover
    Guest --> UC_Newsletter
    Guest --> UC_Auth
    Guest --> UC_Appeal

    Attendee --> UC_Discover
    Attendee --> UC_Auth
    Attendee --> UC_Newsletter
    Attendee --> UC_Checkout
    Attendee --> UC_Waitlist
    Attendee --> UC_Ticket
    Attendee --> UC_Cancel
    Attendee --> UC_OrgApply

    Organizer --> UC_Events
    Organizer --> UC_Venues
    Organizer --> UC_OrgOps
    Organizer --> UC_Gate

    GateStaff --> UC_Gate

    Admin --> UC_Moderate
    Admin --> UC_RBAC
    Admin --> UC_Logs
    Admin --> UC_Platform

    classDef actor fill:#1e1b4b,stroke:#312e81,stroke-width:2px,color:#ffffff;
    classDef uc fill:#f5f3ff,stroke:#7c3aed,stroke-width:1.5px,color:#2e1065;
    class Guest,Attendee,Organizer,GateStaff,Admin actor;
    class UC_Discover,UC_Newsletter,UC_Auth,UC_Appeal,UC_Checkout,UC_Waitlist,UC_Ticket,UC_Cancel,UC_OrgApply,UC_Events,UC_Venues,UC_OrgOps,UC_Gate,UC_Moderate,UC_RBAC,UC_Logs,UC_Platform uc;
```

---

## 4. Data Flow Diagram — Level 0 (Context)

![Data Flow Diagram Level 0](assets/dfd-level-0.png)

```mermaid
flowchart LR
    Attendee["Attendee"]
    Organizer["Organizer"]
    Admin["Admin & Head Admin"]
    Scanner["Gate Scanner"]
    Gateways["Payment Gateways<br/>(Razorpay & Stripe)"]
    CloudEmail["Cloud & Email Services<br/>(Cloudinary, SMTP, Google OAuth,<br/>LibreTranslate, FX & Geocoding)"]

    Platform(("0.0 Frontrow<br/>Event Platform"))

    Attendee -->|"Auth / OAuth / Passkeys, Search Filters,<br/>Order Requests, Waitlist, Reviews, Appeals"| Platform
    Platform -->|"Event Feeds, Checkout Sessions, QR/PDF Passes,<br/>Live SSE Alerts, Localized/Converted Prices"| Attendee

    Organizer -->|"Event Drafts & Editions, Venues, Scoped Categories,<br/>Scanner Credentials, Private Invites, Payout Config"| Platform
    Platform -->|"Approval Status, Attendee Rosters, Revenue Analytics,<br/>Booking & Profile Reminder Notifications"| Organizer

    Admin -->|"Event/Category/Organizer Decisions, RBAC Matrix,<br/>Platform Settings, Appeal Verdicts, Log Cleanup"| Platform
    Platform -->|"Moderation Queues, Audit & Error Logs,<br/>Platform KPIs & System Diagnostics"| Admin

    Scanner -->|"Access Code + Passcode Login,<br/>Scanned Encrypted QR Token / Ticket Code"| Platform
    Platform -->|"Scoped JWT, Live Verification Result,<br/>Attendee & Check-In Confirmation"| Scanner

    Platform <-->|"Create Order / Checkout Session,<br/>Verify Payment, Refunds, Payouts & Webhooks"| Gateways
    Platform <-->|"Media Uploads, Confirmation Emails & OTPs,<br/>OAuth Tokens, Translations, FX Rates, Coordinates"| CloudEmail

    classDef entity fill:#e0f2fe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e;
    classDef proc fill:#ede9fe,stroke:#6d28d9,stroke-width:2.5px,color:#2e1065;
    class Attendee,Organizer,Admin,Scanner,Gateways,CloudEmail entity;
    class Platform proc;
```

---

## 5. Data Flow Diagram — Level 1 (Core Subsystems)

![Data Flow Diagram Level 1](assets/dfd-level-1.png)

```mermaid
flowchart LR
    subgraph ExternalEntities["External Entities"]
        direction TB
        Attendee["Attendee"]
        Organizer["Organizer"]
        Scanner["Gate Scanner"]
        Admin["Admin & Head Admin"]
    end

    subgraph CoreProcesses["Core Platform Subsystems"]
        direction TB
        P1(("1.0 Auth, Passkeys<br/>& Recovery"))
        P2(("2.0 Event, Draft<br/>& Venue Mgmt"))
        P3(("3.0 Booking &<br/>Dual-Gateway Payment"))
        P4(("4.0 QR Pass &<br/>Gate Check-In"))
        P5(("5.0 Real-Time SSE<br/>& WebRTC"))
        P6(("6.0 Admin RBAC,<br/>Moderation & Logs"))
    end

    subgraph StoresAndExternal["Data Stores & External Providers"]
        direction TB
        D1[("D1 Users, Sessions<br/>& RateLimits")]
        D2[("D2 Events, Drafts,<br/>Categories & Venues")]
        D3[("D3 Bookings, Intents<br/>& Waitlist")]
        D4[("D4 Payments &<br/>Organizer Payouts")]
        D5[("D5 Notifications &<br/>Newsletter")]
        D6[("D6 Audit, Error, RBAC,<br/>Settings & Analytics")]
        PayGW["Payment Gateways<br/>(Razorpay & Stripe)"]
        ExtSvcs["External Services<br/>(Cloudinary, SMTP, OAuth,<br/>Puppeteer, FX, Geo, Translate)"]
    end

    Attendee <-->|"Credentials / OAuth / Passkeys / Appeal"| P1
    P1 <-->|"User, Sessions, 2FA, RateLimit"| D1
    P1 <-->|"OAuth & OTP Emails"| ExtSvcs

    Organizer -->|"Events, Drafts, Venues, Categories, Invites"| P2
    Attendee <-->|"Semantic Filters, Waitlist, Reviews"| P2
    P2 <-->|"CRUD Events, Drafts, Categories, Venues"| D2
    P2 <-->|"Waitlist Queue & Promotions"| D3
    P2 <-->|"Media, Geocoding, Translation"| ExtSvcs

    Attendee <-->|"Create Order, Verify Payment, Receipt"| P3
    P3 <-->|"Atomic Stock ($inc)"| D2
    P3 <-->|"BookingIntent & Confirmed Booking"| D3
    P3 <-->|"Payment & Payout Records"| D4
    P3 <-->|"Orders, Checkout, Webhooks, Transfers"| PayGW
    P3 <-->|"FX Rates"| ExtSvcs

    P3 -->|"Trigger Ticket Gen"| P4
    Attendee <-->|"Download Pass (/ticket, /pass)"| P4
    Scanner <-->|"Scanner Auth + Scanned QR Verdict"| P4
    Organizer -->|"Manage Scanners"| P4
    P4 <-->|"ScannerAccess & Check-In State"| D3
    P4 -->|"PDF Pass & Confirmation Email"| ExtSvcs

    P1 -->|"Security Alerts"| P5
    P2 -->|"Event / Waitlist Alerts"| P5
    P3 -->|"Booking Alerts"| P5
    P6 -->|"Moderation Alerts"| P5
    P5 <-->|"Notifications & Subscribers"| D5
    P5 <-->|"SSE Stream & WebRTC Signal"| Attendee
    P5 <-->|"SSE Stream & WebRTC Signal"| Organizer

    Admin <-->|"Moderation, RBAC, Settings, Log Cleanup"| P6
    P6 <-->|"RBAC, Settings, Snapshots, Audit/Error Logs"| D6
    P6 <-->|"Suspend/Approve Users & Organizers"| D1
    P6 <-->|"Approve/Reject Events & Categories"| D2

    classDef entity fill:#e0f2fe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e;
    classDef proc fill:#f3e8ff,stroke:#7c3aed,stroke-width:2px,color:#2e1065;
    classDef store fill:#ecfdf5,stroke:#059669,stroke-width:1.5px,color:#064e3b;
    class Attendee,Organizer,Admin,Scanner,PayGW,ExtSvcs entity;
    class P1,P2,P3,P4,P5,P6 proc;
    class D1,D2,D3,D4,D5,D6 store;
```

---

## 6. Ticket Booking & Confirmation Sequence Diagram

![Ticket Booking & Confirmation Sequence Diagram](assets/booking-sequence-diagram.png)

```mermaid
sequenceDiagram
    autonumber
    actor Attendee
    participant Client as React Client (Booking.jsx)
    participant Server as Express Server (payment & booking controllers)
    participant DB as MongoDB (BookingIntent, Event, Booking, Payment)
    participant Gateway as Razorpay / Stripe
    participant PDF as Puppeteer (generateTicketPdf)
    participant Mail as Nodemailer (SMTP)
    participant SSE as NotificationService (SSE)

    Attendee->>Client: Select ticket tier, quantity & payment gateway
    Client->>Server: POST /api/payments/create-order
    Server->>DB: Validate Event approval, capacity & ticket availability

    alt Free Ticket ($0)
        Server->>DB: Event.findOneAndUpdate ($elemMatch sold <= max - qty, $inc sold & bookingsCount)
        Server->>DB: Create Payment (amount=0, paid) & Booking + AES-256-GCM qrToken
        Server-->>Client: 200 OK { isFree: true, booking }
    else Razorpay Checkout
        Server->>Gateway: razorpay.orders.create(amount, currency, receipt, notes)
        Gateway-->>Server: Return orderId
        Server->>DB: Create Payment (status="created") & BookingIntent (status="created")
        Server-->>Client: 200 OK { gateway: "razorpay", orderId, razorpayKeyId }
        Client->>Gateway: Open Razorpay modal & complete payment
        Gateway-->>Client: Return razorpay_payment_id, razorpay_order_id, razorpay_signature

        par Synchronous Client Verification
            Client->>Server: POST /api/payments/verify (orderId, paymentId, signature)
            Server->>Server: Verify HMAC SHA-256 (orderId + "|" + paymentId)
        and Asynchronous Gateway Webhook
            Gateway->>Server: POST /api/payments/webhook (raw Buffer body)
            Server->>Server: crypto.timingSafeEqual HMAC SHA-256 (x-razorpay-signature)
        end

        Server->>DB: fulfillBookingFromIntent() — atomically claim Intent -> $inc stock -> create Booking + qrToken
        Server-->>Client: 200 OK { booking }
    else Stripe Checkout
        Server->>Gateway: createStripeCheckoutSession(amount, currency, successUrl, cancelUrl)
        Gateway-->>Server: Return sessionId & checkoutUrl
        Server->>DB: Create Payment (status="created") & BookingIntent (status="created")
        Server-->>Client: 200 OK { gateway: "stripe", sessionId, checkoutUrl }
        Client->>Gateway: Redirect to Stripe Hosted Checkout & pay
        Gateway-->>Client: Redirect /booking/:id?stripe_session_id={CHECKOUT_SESSION_ID}
        Client->>Server: POST /api/payments/verify { gateway: "stripe", stripe_session_id }
        Server->>Gateway: retrieveStripeCheckoutSession() -> assert payment_status === "paid"
        Server->>DB: fulfillBookingFromIntent() — atomically claim Intent -> $inc stock -> create Booking + qrToken
        Server-->>Client: 200 OK { booking }
    end

    Note over Server,SSE: Post-Confirmation Fulfillment Pipeline
    Server->>PDF: generateTicketPdf(booking, event) (A4 landscape PDF or .html fallback)
    PDF-->>Server: Return file path -> save booking.ticketPdf
    Server--)Mail: sendBookingConfirmationEmail({ booking, event, pdfPath }) [async]
    Server->>SSE: sendNotification(booking_confirmed -> Attendee, booking_created -> Organizer)
    SSE-->>Client: SSE event: notification { type: "booking_confirmed" }
    Client->>Server: GET /api/bookings/:id/ticket (downloadTicket)
    Server-->>Client: Stream ticket-<bookingId>.pdf (or .html fallback)
```
