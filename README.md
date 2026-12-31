# Frontrow: Online Event Booking and Management Platform

> *Your pass to the rooms where culture happens.*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-frontrow--web-7C3AED?style=flat&logo=render&logoColor=white)](https://frontrow-web-ti7x.onrender.com)
[![React 19](https://img.shields.io/badge/React-19.2-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-6%2B-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Automated Tests](https://img.shields.io/badge/Automated%20Tests-274%20Passing-brightgreen)](docs/TESTING.md)
[![CI](https://github.com/Nilesh-Somani/Frontrow/actions/workflows/ci.yml/badge.svg)](https://github.com/Nilesh-Somani/Frontrow/actions/workflows/ci.yml)
[![Render Ready](https://img.shields.io/badge/Render-Ready-46E3B7?logo=render&logoColor=white)](render.yaml)
[![MIT License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

An enterprise-grade, full-stack monorepo platform built for high-concurrency event ticketing, **zero-overbooking atomic checkout**, **AES-256-GCM encrypted QR admission passes**, **WebAuthn Passkeys & 2FA**, **10-domain granular RBAC**, and **real-time SSE + WebRTC notifications**.

---

## Live Demo

| Service | Live URL | Notes |
| :--- | :--- | :--- |
| **Frontend App (Render Static Site)** | [https://frontrow-web-ti7x.onrender.com](https://frontrow-web-ti7x.onrender.com) | React 19 + Vite SPA (`frontrow-web`) |
| **Backend API (Render Web Service)** | [https://frontrow-api-rzjj.onrender.com](https://frontrow-api-rzjj.onrender.com) | Node.js ESM + Express API (`frontrow-api`) |
| **API Health Check** | [https://frontrow-api-rzjj.onrender.com/api/health](https://frontrow-api-rzjj.onrender.com/api/health) | MongoDB & runtime readiness probe |

> **Render Free-Tier Cold Start Note:** The backend API runs on a Render Free Web Service, which spins down after 15 minutes of inactivity. Expect a **~30–50 second cold start** on the first API request after idle periods; subsequent requests respond normally.

<!-- DEMO_ACCOUNTS_START -->
### Demo Accounts (Auto-Synced Showcase Credentials)

> Generated with cryptographically random credentials via `npm run db:seed:showcase --prefix server -- --confirm-reset`. The singleton `headAdmin` account is intentionally excluded.

| Role / Persona | Email / Access Code (`userId` / `scope`) | Password / Passcode | Showcase Capabilities |
| :--- | :--- | :--- | :--- |
| Attendee — Power Attendee | `ananya.kapoor@frontrow.demo` (`ananya_kapoor`) | `kFs@bK@5e8U5Ss4*` | Completed profile, saved events, multi-address book, active+revoked sessions, 6mo bookings, verified photo reviews |
| Attendee — Global Explorer Attendee | `liam.brooks@frontrow.demo` (`liam_brooks`) | `p5*fK&R4K!czEQoA` | Dark theme, multi-currency USD/GBP/EUR bookings (Razorpay + Stripe), London & SF addresses |
| Attendee — Waitlisted & Invited Attendee | `priya.nair@frontrow.demo` (`priya_nair`) | `pMtg2-E27=Mo2_bY` | Active EventWaitlist entries (waiting & notified) + private event invitations (accepted & pending) |
| Attendee — Suspended (Pending Appeal) | `rohan.verma@frontrow.demo` (`rohan_verma`) | `p6Mq+2t7!wsUF-ih` | Suspended account (accountDeleted: true) with pending suspensionAppeal for Admin Appeals Queue |
| Attendee — Suspended (Rejected Appeal) | `kabir.mehta@frontrow.demo` (`kabir_mehta`) | `LzVt8@axLW3!JrdT` | Suspended account (accountDeleted: true) with rejected suspensionAppeal & admin review note |
| Organizer — Approved Music & Live Festival Organizer | `aarav.live@frontrow.demo` (`aarav_live`) | `G2bUc*e#qx8ckGiC` | Mumbai/London; verified bank + after_event payout; active/archived venues; permanent+temporary scanners; live today event |
| Organizer — Approved Tech & AI Summit Organizer | `isha.tech@frontrow.demo` (`isha_tech`) | `XD-4!9AV_MG*8Fhg` | Bengaluru/SF/Singapore; verified UPI + during_event payout; 3-edition Series, fixed currency rates, private invite-only, sold-out+waitlist |
| Organizer — Approved Wellness, Arts & Culinary Organizer | `meera.wellness@frontrow.demo` (`meera_wellness`) | `P@y%43HSbu-5WMJK` | New Delhi/NYC/London; pending razorpay_linked + per_booking payout; free community, paid workshops, pending/rejected & soft-deleted events |
| Organizer — Pending Organizer (7d Left) | `vikram.stage@frontrow.demo` (`vikram_stage`) | `_4aek*Kc9wPvMJeC` | Pending approval inside 10-day window (isCompleted: true, incompleteDeadlineAt: +7d); pending events & active draft |
| Organizer — Locked Incomplete Organizer (-3d Past Deadline) | `dev.summits@frontrow.demo` (`dev_summits`) | `vhd=4mp$U_U&WT5T` | Pending incomplete organizer past 10-day deadline (isCompleted: false, incompleteDeadlineAt: -3d) |
| Organizer — Rejected Organizer | `sanya.curates@frontrow.demo` (`sanya_curates`) | `&73JU594-xoFQJ@j` | Rejected application (status: rejected, isCompleted: true, rejectionReason + refunded registration payment) |
| Admin — Full Moderator Admin | `aditi.mod@frontrow.demo` (`aditi_mod`) | `G7-Rxc*Ew3a@QkAp` | Default full admin permissions across events, categories, organizers, users, settings, logs & RBAC |
| Admin — Operations & Support Admin | `arjun.ops@frontrow.demo` (`arjun_ops`) | `43Hn-!v#zMWQoaru` | Scoped to users, suspension appeals, bookings, notifications, audit logs & error logs |
| Admin — Restricted Analyst Admin (Read-Only) | `neha.analyst@frontrow.demo` (`neha_analyst`) | `2472_7YsbH*-Crr7` | 10-domain RBAC demo: strictly read-only view permissions (no mutate, delete, or approve) |
| Gate Scanner — Aarav Main Gate Supervisor | `scan_aarav_main` (`permanent`) | `6F6EE5W53C` | Permanent organizer-wide gate scanner for Resonance Live |
| Gate Scanner — Winter Sessions Gate A | `scan_live_gatea` (`temporary`) | `WZ73EMNVNJ` | Temporary scanner active TODAY (Dec 26, 2026) for Frontrow Live Acoustic Showcase |
| Gate Scanner — Monsoon Fest VIP Gate | `scan_fest_vip` (`temporary`) | `VY89QDGHSZ` | Temporary scanner scoped to Echoes of Sound Festival |
| Gate Scanner — Frontier Summit Check-in | `scan_isha_summit` (`permanent`) | `WTTNN8X5EY` | Permanent organizer-wide scanner for Frontier Stack Guild |
<!-- DEMO_ACCOUNTS_END -->

---

## Table of Contents

- [Live Demo](#live-demo)
- [Overview & Architectural Highlights](#overview--architectural-highlights)
- [Feature Overview](#feature-overview)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Screenshots & UI Wireframes](#screenshots--ui-wireframes)
- [Folder Structure](#folder-structure)
- [Local Setup & Environment Configuration](#local-setup--environment-configuration)
- [API & Security Overview](#api--security-overview)
- [Testing & Verification](#testing--verification)
- [Deployment (Render Free Tier & Docker)](#deployment-render-free-tier--docker)
- [Troubleshooting](#troubleshooting)
- [Documentation Links](#documentation-links)
- [License](#license)

---

## Overview & Architectural Highlights

Frontrow solves real-world ticketing bottlenecks by combining atomic database guarantees with a real-time push architecture. Built with **React 19**, **Vite (Rolldown)**, **Redux Toolkit**, **Node.js (ESM)**, **Express**, and **MongoDB**, Frontrow provides dedicated workspaces for **Attendees**, **Event Organizers**, **Gate Scanners**, **Administrators**, and the **Head Admin**.

| Engineering Pillar | Implementation Details |
| :--- | :--- |
| **Zero-Overbooking Guarantee** | Conditional MongoDB `findOneAndUpdate` (`$inc` + `$lte` capacity bounds + `arrayFilters`) paired with idempotent `BookingIntent` claiming eliminates race-condition overselling across Razorpay, Stripe, and free checkouts. |
| **Cryptographic QR & Gate Isolation** | Confirmed tickets receive **AES-256-GCM** authenticated QR tokens (`EH1.<iv>.<tag>.<ct>`) and Puppeteer PDF passes (with automatic `.html` fallback). Organizers issue isolated `ScannerAccess` gate credentials that verify passes without inflating user counts or accessing organizer dashboards. |
| **Enterprise Auth & Governance** | Supports HTTP-only cookie + bearer JWT sessions with per-device revocation, **TOTP 2FA**, **WebAuthn Passkeys**, **Google OAuth 2.0**, signed-token suspension recovery appeals, and a **10-domain RBAC** matrix. |
| **Hybrid Real-Time Hub** | Persistent Server-Sent Events (`/api/notifications/stream`) sync booking, waitlist, and moderation alerts across browser tabs and relay WebRTC peer signaling (`/signal`). |
| **Distributed Security Gateway** | MongoDB TTL-backed rate limiting (`RateLimitRecord` with in-memory fallback), prototype-pollution guards, abusive scan detection, and bounded payloads. |
| **Performance & Localization** | Route-level `React.lazy` splitting + Rolldown `manualChunks` keeps the entry `index` chunk at **405.85 kB** (**97.98 kB** gzip), alongside **10-language i18n** hydration and live/fixed multi-currency conversion. |

---

## Feature Overview

- **Public Event Discovery:** Semantic path-based search and filtering (`/events/category/...`, `/events/location/...`, `/events/date/...`) by keyword, category, tags, date range, and attendance mode (`physical`, `online`, `hybrid`), plus featured events and sold-out waitlists with auto-promotion.
- **4-Step Checkout & Dual Gateways:** Handles zero-cost registrations alongside paid ticket orders and organizer registration fees via **Razorpay** and **Stripe** (simultaneous Test/Live mode switching controlled by `PlatformSettings`), saved billing addresses, and automatic ticket download.
- **Attendee Wallet & Self-Service:** View booking history, download branded PDF/HTML tickets, display encrypted digital QR passes (`TicketPassCard`), cancel eligible reservations with automatic seat rollback, and submit verified attendee reviews with photos.
- **Organizer Studio & Gate Scanners:** Multi-step event wizard with auto-saved drafts (`EventDraft`), multi-venue management, recurring event editions, private email invitations, live revenue analytics, attendee CSV export/messaging, and temporary/permanent gate scanner staff accounts (`ScannerAccess`).
- **Administrative Control Center:** Persistent `AdminShell` with event moderation queues, category proposals, organizer onboarding verification, user suspension & appeal review, audit/error log triage (3-state error lifecycle), website settings, and real-time RBAC matrix controls.
- **User Security & Personalization:** Profile privacy toggles, avatar version history, active device session management, TOTP 2FA, WebAuthn Passkeys, 3-password reuse blocking (`zxcvbn`), 7 date formats, Light/Dark/System themes, and 10 languages.

---

## Technology Stack

### Frontend (`client/`)
- **Framework:** React 19 (`react ^19.2.0`, `react-dom ^19.2.0`)
- **Build Tool:** Vite with Rolldown (`vite: npm:rolldown-vite@7.2.5`)
- **Routing & State:** React Router v6 (`react-router-dom ^6.22.0`), Redux Toolkit (`@reduxjs/toolkit`, `react-redux`)
- **Styling & Icons:** Tailwind CSS v4 (`@tailwindcss/vite`, `@tailwindcss/postcss`), Lucide React, Heroicons, React Icons
- **Auth, Scanning & UX:** WebAuthn Passkeys (`@simplewebauthn/browser`), `jsqr`, `zxcvbn`, `@dnd-kit/*`
- **HTTP Client:** Axios (bearer token, `x-session-id`, and `withCredentials: true` interceptors)
- **Testing:** Node.js native test runner (`node:test` & `node:assert/strict`)

### Backend (`server/`)
- **Runtime & Framework:** Node.js (ESM, `"type": "module"`), Express.js (`express ^4.21.2`)
- **Database & ODM:** MongoDB (`v6+`), Mongoose 8 (`mongoose ^8.9.5`) — **19+1** models, **16** REST route modules
- **Auth & Cryptography:** JWT (`jsonwebtoken`), HTTP-only cookies (`eh_auth_token`), `bcryptjs`, TOTP 2FA, WebAuthn (`@simplewebauthn/server`), Google OAuth 2.0, Node `crypto` (AES-256-GCM QR & billing encryption)
- **Payments:** Razorpay Node.js SDK & Stripe REST API integration
- **Documents, Media & Email:** Puppeteer (PDF tickets with `.html` fallback), `qrcode`, Cloudinary SDK, Nodemailer
- **Testing:** Node.js native test runner (`node:test` & `node:assert/strict`)

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client ["Client Layer (React 19 + Vite Rolldown + Redux Toolkit)"]
        UI[Attendee / Organizer / Scanner / Admin UI]
        Store[Redux Toolkit Store]
        SSEHook[useNotifications Hook]
    end

    subgraph Server ["Backend Gateway (Express.js ESM)"]
        Gateway[Security Gateway & TTL Rate Limiter]
        AuthMiddleware[JWT Cookie / Bearer & 10-Domain RBAC]
        EventController[Event, Draft & Slug Engine]
        BookingController[Atomic Booking & AES-256-GCM QR Engine]
        PaymentController[Razorpay & Stripe Controller]
        NotificationService[Hybrid SSE & WebRTC Signaling]
    end

    subgraph DataServices ["Persistence & External Services"]
        MongoDB[(MongoDB: 19+1 Models & TTL Store)]
        Cloudinary[Cloudinary CDN]
        Gateways[Razorpay & Stripe APIs]
        Puppeteer[Puppeteer PDF / HTML Fallback]
    end

    UI --> Store
    Store --> Gateway
    Gateway --> AuthMiddleware
    SSEHook <--> NotificationService
    AuthMiddleware --> EventController
    AuthMiddleware --> BookingController
    AuthMiddleware --> PaymentController
    EventController <--> MongoDB
    BookingController <--> MongoDB
    PaymentController --> Gateways
    BookingController --> Puppeteer
    EventController --> Cloudinary
```

### Architecture & ER Visual Previews

| System Architecture | Entity-Relationship Model |
| :---: | :---: |
| ![System Architecture](docs/assets/system-architecture.png) | ![ER Diagram](docs/assets/er-diagram.png) |

For deeper diagrams and sequence flows, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ARCHITECTURE_DIAGRAMS.md](docs/ARCHITECTURE_DIAGRAMS.md), and [docs/SECURITY_GATEWAY.md](docs/SECURITY_GATEWAY.md).

---

## Screenshots & UI Wireframes

High-resolution architectural wireframes from [`docs/assets/`](docs/assets/) are embedded below, mapped to the production React layouts documented in [docs/WIREFRAMES.md](docs/WIREFRAMES.md).

| Landing Page (`wireframe-landing.png`) | Event Discovery (`wireframe-event-discovery.png`) |
| :---: | :---: |
| ![Landing Wireframe](docs/assets/wireframe-landing.png) | ![Event Discovery Wireframe](docs/assets/wireframe-event-discovery.png) |
| *Hero search, categories, featured & upcoming grids, newsletter, stats* | *Search bar, sort, segmented scope, collapsible filters, grid/list & pagination* |

| Event Details & Checkout (`wireframe-event-details-checkout.png`) | Organizer Studio (`wireframe-organizer-dashboard.png`) |
| :---: | :---: |
| ![Event Details & Checkout Wireframe](docs/assets/wireframe-event-details-checkout.png) | ![Organizer Dashboard Wireframe](docs/assets/wireframe-organizer-dashboard.png) |
| *Tabbed event overview, sticky ticket picker, 4-step checkout & QR pass* | *4-col KPIs, quick actions, revenue & attendance charts, events & activity feeds* |

| Admin Control Panel (`wireframe-admin-panel.png`) |
| :---: |
| ![Admin Panel Wireframe](docs/assets/wireframe-admin-panel.png) |
| *Persistent AdminShell sidebar, 6 KPIs, moderation queues, audit & error logs* |

---

## Folder Structure

```text
Frontrow/
├── client/                      # Frontend Application (React 19 + Vite Rolldown)
│   ├── public/                  # Static assets (hero-bg.jpg, live captures in assets/)
│   ├── src/
│   │   ├── api/                 # Axios instance & session/auth interceptors
│   │   ├── components/          # Reusable layout, event, admin & route components
│   │   ├── context/             # React context providers (OverlayLoader)
│   │   ├── hooks/               # Custom hooks (notifications, payments, session heartbeat, etc.)
│   │   ├── layouts/             # MainLayout, AuthLayout, AdminShell, ErrorLayout
│   │   ├── locales/             # 10-language i18n JSON bundles (en, hi, es, fr, de, zh, ja, ar, pt, ru)
│   │   ├── pages/               # Lazy-loaded pages (Public, Booking, Organizer, Scanner, Admin)
│   │   ├── sections/            # Modular page sections (UserSettings)
│   │   ├── store/               # Redux Toolkit slices
│   │   ├── ui/                  # Custom UI primitives (Button, Modal, DatePicker, Toast, Toggle)
│   │   ├── utils/               # Route builders/loaders, theme, permissions, validation
│   │   ├── App.jsx              # Root router (React Router v6) & theme listener
│   │   └── main.jsx             # React entry point
│   ├── tests/                   # 27 automated client test suites (`node:test`)
│   ├── .env.example             # Frontend environment template
│   ├── package.json
│   └── vite.config.js           # Rolldown manualChunks configuration
├── server/                      # Backend Application (Node.js ESM + Express)
│   ├── scripts/                 # DB reset (`dbReset.js`) & seeding (`seedTestData.js`, `seedShowcaseData.js`)
│   ├── src/
│   │   ├── config/              # DB, env, Cloudinary, Razorpay, Stripe, 10-domain permissions, Head Admin init
│   │   ├── controllers/         # Auth, OAuth, Passkey, Events, Bookings, Payments, Scanners, Admin
│   │   ├── middleware/          # Auth, RBAC permissions, security gateway, audit, multer, validation
│   │   ├── models/              # 19 Mongoose schemas (User, Event, Booking, ScannerAccess, etc.)
│   │   ├── routes/              # 16 Express API route modules under `/api/*`
│   │   ├── services/            # Analytics, email, currency, geocoding, log cleanup, SSE, translation
│   │   ├── templates/           # Printable perforated ticket template (`ticket.html`)
│   │   ├── utils/               # ApiError, ApiResponse, cookies, ticketCrypto, billingCrypto, PDF
│   │   ├── app.js               # Express app, middleware, `/api` routes, optional SPA serving
│   │   └── server.js            # HTTP server bootstrap, DB init & graceful shutdown
│   ├── tests/                   # 30 automated backend test suites (`node:test`)
│   ├── .env.example             # Backend environment template
│   └── package.json
├── docs/                        # Architecture, API, database, security, wireframes & testing docs
├── Dockerfile                   # Single-container production build (Chromium + SERVE_CLIENT=true)
├── render.yaml                  # Render Blueprint (Split: Static Site client + Node API service)
├── package.json                 # Monorepo root workspace scripts
└── README.md                    # Primary repository overview
```

---

## Local Setup & Environment Configuration

### 1. Prerequisites
- **Node.js:** `v18.0.0+` (`Node 20` used in the production `Dockerfile`)
- **MongoDB:** `v6.0+` local server or MongoDB Atlas URI
- **npm:** `v9+`

### 2. Clone & Install Dependencies
```bash
git clone https://github.com/Nilesh-Somani/Frontrow.git
cd Frontrow

# Install root, server, and client workspace dependencies
npm install
```

### 3. Configure Environment Variables

Copy the example templates into active `.env` files before booting:

```bash
# Backend environment
cp server/.env.example server/.env

# Frontend environment
cp client/.env.example client/.env
```
*(On Windows PowerShell, use `Copy-Item server/.env.example server/.env` and `Copy-Item client/.env.example client/.env`.)*

#### Backend Variables ([`server/.env.example`](server/.env.example))
| Variable Group | Keys | Notes |
| :--- | :--- | :--- |
| **Server & Cookies** | `PORT`, `NODE_ENV`, `TRUST_PROXY`, `SERVE_CLIENT`, `CROSS_SITE_COOKIES` | Set `CROSS_SITE_COOKIES=true` when hosting client & API on separate domains. |
| **Database** | `MONGO_URI` | Local `mongodb://127.0.0.1:27017/eventdb` or MongoDB Atlas URI (`MONGO_URI_TEST` optional for tests). |
| **Security & Crypto** | `JWT_SECRET`, `JWT_EXPIRES_IN`, `TICKET_QR_SECRET`, `BILLING_SECRET` | `JWT_SECRET` must be `>= 16` chars in production; QR/billing secrets fall back to `JWT_SECRET` if omitted. |
| **CORS Origins** | `FRONTEND_URL`, `CLIENT_URL` | Comma-separated origins (`http://localhost:5173` locally; e.g., `https://frontrow-web-ti7x.onrender.com` on Render). |
| **Head Admin Seed** | `HEAD_ADMIN_EMAIL`, `HEAD_ADMIN_PASSWORD`, `HEAD_ADMIN_USER_ID` | `HEAD_ADMIN_PASSWORD` is required in production. |
| **Payments** | `RAZORPAY_*` (mode, key/secret, test/live pairs, webhook secret), `STRIPE_*` (mode, publishable/secret, test/live pairs), `ORGANIZER_REGISTRATION_FEE` | Supports simultaneous Test & Live credentials switched by `PlatformSettings`. |
| **Media & Email** | `CLOUDINARY_*`, `SENDGRID_API_KEY`, `BREVO_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | **Render Free Web Services block outbound SMTP ports (`25`/`465`/`587`)**, so production free-tier emails use HTTPS port-443 APIs (`SENDGRID_API_KEY`, `BREVO_API_KEY`, or `RESEND_API_KEY` + `EMAIL_FROM`) built into `server/src/utils/sendEmail.js`. `SMTP_*` works locally or on Render Paid tiers; local dev falls back cleanly if omitted. |
| **OAuth & Passkeys** | `OAUTH_CALLBACK_BASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_ORIGIN`, `WEBAUTHN_RP_NAME` | Configure production origin/callback URLs (e.g., `OAUTH_CALLBACK_BASE_URL=https://frontrow-api-rzjj.onrender.com`, `WEBAUTHN_RP_ID=frontrow-web-ti7x.onrender.com`, `WEBAUTHN_RP_ORIGIN=https://frontrow-web-ti7x.onrender.com`). |
| **Optional Services** | `GOOGLE_GEOCODING_API_KEY`, `LIBRETRANSLATE_URL`, `LIBRETRANSLATE_API_KEY` | Optional venue geocoding and translation providers. |

#### Frontend Variables ([`client/.env.example`](client/.env.example))
```env
# Backend API Server Origin (base URL without /api; axios.js also strips trailing /api if included)
# Leave unset in production for same-origin deployments (defaults to window.location.origin).
VITE_API_URL=http://localhost:5000

# Razorpay Client Public Key
VITE_RAZORPAY_KEY_ID=rzp_test_placeholder_key
```
*(Optional footer social links `VITE_SOCIAL_FACEBOOK`, `VITE_SOCIAL_TWITTER`, `VITE_SOCIAL_INSTAGRAM`, and `VITE_SOCIAL_LINKEDIN` can also be added if needed.)*

### 4. Database Setup & Development Servers

On startup, `server/src/server.js` connects to MongoDB, initializes the Head Admin (`initHeadAdmin`), seeds default categories (`initCategories`), and syncs schema indexes.

```bash
# Optional: seed sample data, full Cloudinary showcase dataset, or reset DB
npm run db:seed --prefix server
npm run db:seed:showcase --prefix server -- --confirm-reset
npm run db:reset --prefix server

# Start both backend (http://localhost:5000) and frontend (http://localhost:5173) concurrently
npm run dev
```

Or run workspaces individually:
- **Backend:** `npm run dev --prefix server`
- **Frontend:** `npm run dev --prefix client`

### 5. Production Build Check
```bash
npm run build --prefix client
npm start --prefix server
```

---

## API & Security Overview

### REST API Route Modules (`16` Modules + Health Probes)

Health checks are exposed at `/health`, `/healthz`, and `/api/health`. Domain endpoints are mounted under `/api`:

| Base Route | Responsibility |
| :--- | :--- |
| `/api/auth` | Registration, login, TOTP 2FA challenges, Google OAuth, WebAuthn passkeys, suspension appeals, logout |
| `/api/users` | Profile, avatar version history, security (2FA/passkeys), active device sessions, billing, saved addresses, bookmarks |
| `/api/events` | Public catalog, semantic filters, recurring editions, waitlists, reviews, private invites, organizer CRUD |
| `/api/event-draft` | Auto-saved multi-step event creation drafts |
| `/api/bookings` | Ticket reservations, encrypted QR pass retrieval, PDF/HTML download, QR check-in verification, cancellations |
| `/api/payments` | Gateway config, Razorpay/Stripe order & session creation, signature verification, organizer fee checkout, webhooks |
| `/api/scanners` | Organizer gate scanner staff credential creation, status updates, and revocation |
| `/api/notifications` | Persistent notifications, SSE stream (`/stream`), WebRTC signaling (`/signal`), newsletter subscriptions |
| `/api/admin` | Moderation queues, user/role/appeal management, RBAC matrix, audit/error logs, platform settings |
| `/api/categories` | Event category listing, organizer proposals, and administration |
| `/api/venues` | Event venue directory and organizer multi-venue management |
| `/api/analytics` | Organizer revenue/attendance snapshots and platform-wide metrics |
| `/api/upload` | Multipart image and document uploads (Cloudinary with local fallback) |
| `/api/errors` | Client/server error log reporting and 3-state resolution |
| `/api/currency` | Live & fixed currency conversion rates |
| `/api/translations` | Dynamic UI bundle hydration and content translation endpoints |

See [docs/API.md](docs/API.md) for full request/response schemas.

### Roles & Permissions (10-Domain RBAC)

```mermaid
flowchart TD
    Guest["Guest (Public)"] --> User["user (Attendee)"]
    User --> Organizer["organizer (Per-Account Permissions)"]
    Organizer --> Admin["admin (Per-Account Permissions)"]
    Admin --> HeadAdmin["headAdmin (Supreme Authority)"]
    Organizer -. "Issues scoped credentials" .-> Scanner["scanner (Gate Staff Only)"]
```

- **Guest:** Browse public events, semantic filters, categories, public profiles, and newsletter signup.
- **user:** Shared role permissions for booking, cancellations, PDF/HTML tickets, reviews, saved events, and organizer applications.
- **organizer:** Per-account permissions for event drafts/submissions, venues, ticket tiers, attendee management, analytics, and gate scanner provisioning.
- **admin:** Created by Head Admin with explicit per-account grants across moderation, user/appeal management, and logs.
- **headAdmin:** Singleton authority (`HEAD_ADMIN_EMAIL`) with immutable permissions across all 10 domains (`events`, `categories`, `bookings`, `users`, `organizers`, `notifications`, `settings`, `analytics`, `permissions`, `logging`).
- **scanner:** Separate `ScannerAccess` accounts (`temporary` event-scoped or `permanent` organizer-scoped) restricted strictly to ticket verification.

---

## Testing & Verification

Both workspaces use Node's built-in test runner (`node:test` and `node:assert/strict`) with **57 test suites** and **274 passing tests** (`139` server + `135` client):

```bash
# Run backend test suite (30 suites, 139 tests — sequential execution against isolated test DB)
npm test --prefix server

# Run frontend unit & regression tests (27 suites, 135 tests)
npm test --prefix client

# Run frontend ESLint checks
npm run lint --prefix client

# Validate frontend production build (outputs ~405.85 kB index entry chunk)
npm run build --prefix client
```

Detailed test coverage notes and QA checklists are in [docs/TESTING.md](docs/TESTING.md).

---

## Deployment (Render Free Tier & Docker)

Frontrow provides two production-ready Render configurations:

### Option 1: Render Split Architecture (`render.yaml` Blueprint)
Deploys two Render Free Tier services via [`render.yaml`](render.yaml) (live deployment: [`frontrow-web`](https://frontrow-web-ti7x.onrender.com) + [`frontrow-api`](https://frontrow-api-rzjj.onrender.com)):
1. **Backend Web Service (`frontrow-api` — [`https://frontrow-api-rzjj.onrender.com`](https://frontrow-api-rzjj.onrender.com)):** Node runtime in `server/` (`npm install` -> `npm start`, health check [`/api/health`](https://frontrow-api-rzjj.onrender.com/api/health)). Sets `CROSS_SITE_COOKIES=true`, `SERVE_CLIENT=false`, and `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` for fast builds (ticket downloads gracefully fall back to printable `.html` passes when Chromium is omitted).
   - **CORS, OAuth & WebAuthn:** Set `FRONTEND_URL=https://frontrow-web-ti7x.onrender.com`, `CLIENT_URL=https://frontrow-web-ti7x.onrender.com`, `OAUTH_CALLBACK_BASE_URL=https://frontrow-api-rzjj.onrender.com`, `WEBAUTHN_RP_ID=frontrow-web-ti7x.onrender.com`, and `WEBAUTHN_RP_ORIGIN=https://frontrow-web-ti7x.onrender.com`.
   - **Email on Render Free Tier:** **Render Free Web Services block outbound SMTP ports (`25`, `465`, `587`).** Production free-tier deployments should configure an HTTPS port-443 email API key (`SENDGRID_API_KEY`, `BREVO_API_KEY`, or `RESEND_API_KEY`) along with `EMAIL_FROM`—built directly into [`server/src/utils/sendEmail.js`](server/src/utils/sendEmail.js). Standard `SMTP_*` transport works locally and on Render Paid tiers.
2. **Frontend Static Site (`frontrow-web` — [`https://frontrow-web-ti7x.onrender.com`](https://frontrow-web-ti7x.onrender.com)):** Static build in `client/` (`npm install && npm run build`, publishes `dist/`) with SPA rewrite (`/*` -> `/index.html`) and `VITE_API_URL=https://frontrow-api-rzjj.onrender.com`.

### Option 2: Single-Container Docker (`Dockerfile`)
Deploys both the built React SPA and Express API from one container using [`Dockerfile`](Dockerfile):
- Based on `node:20-bookworm-slim` with system **Chromium** (`PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium`) for full server-side **PDF ticket** generation.
- Builds `client/dist` during image creation and runs Express with `SERVE_CLIENT=true` and `CROSS_SITE_COOKIES=false` (same-origin cookies; `VITE_API_URL` stays unset).

---

## Troubleshooting

| Symptom | Probable Cause | Corrective Action |
| :--- | :--- | :--- |
| `ECONNREFUSED 127.0.0.1:27017` | Local MongoDB service is stopped | Start `mongod` or configure a MongoDB Atlas URI in `MONGO_URI`. |
| `JWT_SECRET must be configured...` | Missing or `< 16` char secret in production | Set `JWT_SECRET` to at least 16 characters when `NODE_ENV=production`. |
| `Invalid Signature` during checkout | Mismatched Razorpay/Stripe credentials | Verify `RAZORPAY_*` / `STRIPE_*` keys and active mode (`test`/`live`). |
| Auth cookie missing across origins | Cross-site cookie flags disabled | Set `CROSS_SITE_COOKIES=true` when `SERVE_CLIENT=false` on separate origins. |
| Ticket downloads as `.html` instead of `.pdf` | Chromium omitted (`PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`) | Expected fallback on Render Native Node; deploy via [`Dockerfile`](Dockerfile) for Chromium PDF output. |
| Emails time out / fail on Render Free Tier | Outbound SMTP ports (`25`/`465`/`587`) are blocked on Render Free | Configure `SENDGRID_API_KEY`, `BREVO_API_KEY`, or `RESEND_API_KEY` + `EMAIL_FROM` for HTTPS port-443 delivery via `server/src/utils/sendEmail.js`. |

---

## Documentation Links

- [System Architecture](docs/ARCHITECTURE.md)
- [Architecture & Sequence Diagrams](docs/ARCHITECTURE_DIAGRAMS.md)
- [UI Wireframes & Screen Flows](docs/WIREFRAMES.md)
- [Project Structure](docs/PROJECT_STRUCTURE.md)
- [REST API Reference](docs/API.md)
- [Database Design & Schemas](docs/DATABASE.md)
- [Security Gateway](docs/SECURITY_GATEWAY.md)
- [Notification & WebRTC System](docs/NOTIFICATION_SYSTEM.md)
- [Setup & Installation Guide](docs/SETUP.md)
- [Testing Strategy & QA Guide](docs/TESTING.md)
- [Contributing Guidelines](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)

---

## License

This project is licensed under the MIT License. See [`LICENSE`](LICENSE) and [`package.json`](package.json) for details.
