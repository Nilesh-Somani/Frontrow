# Frontrow Project Structure & Architecture Map

> **Authoritative Repository Map**
> Keep this document updated whenever files or modules are created, deleted, moved, or restructured.
> Consult this map first before performing broad repository searches.

---

## 1. Directory Tree & Module Responsibilities

### 1.1 Root Configuration & Deployment
```text
Frontrow/
├── .github/workflows/
│   ├── ci.yml                   # GitHub Actions CI pipeline (server & client tests, lint, build)
│   └── keep-alive.yml           # Scheduled Render keep-alive health ping workflow
├── client/                      # React 19 + Vite (Rolldown) Frontend Workspace
├── server/                      # Node.js ESM + Express Backend Workspace
├── docs/                        # System, API, Database, Security, Testing & Wireframe Docs
├── CONTRIBUTING.md              # Contribution guidelines, coding standards & local QA workflow
├── Dockerfile                   # Single-container production image (Chromium + SERVE_CLIENT=true)
├── LICENSE                      # MIT License
├── package.json                 # Root npm workspaces & concurrent dev/build scripts
├── README.md                    # Primary repository entry point
├── render.yaml                  # Render Blueprint (Split: frontrow-api + frontrow-web)
└── SECURITY.md                  # Security architecture overview & vulnerability reporting policy
```

---

### 1.2 Frontend (`client/`)

```text
client/
├── index.html                   # HTML entry point with early theme flash-prevention script & inline SVG favicon
├── vite.config.js               # Vite (rolldown-vite) config with React plugin, Tailwind v4, and vendor chunking
├── .env.example                 # Frontend environment template (VITE_API_URL, VITE_RAZORPAY_KEY_ID)
├── package.json                 # Frontend scripts (`dev`, `build`, `lint`, `test`, `preview`)
├── tests/                       # 26 automated Node.js (`node:test`) frontend test suites
└── src/
    ├── main.jsx                 # Client entry point: mounts Redux Provider & App
    ├── App.jsx                  # React Router v6 `createBrowserRouter` + loaders, layouts & role/permission guards
    ├── index.css                # Global CSS variables (`--bg-app`), Tailwind v4 `@theme` tokens & root scroll rules
    │
    ├── api/
    │   └── axios.js             # Centralized Axios instance (`withCredentials: true`, Bearer + `x-session-id`, 429/401 handlers)
    │
    ├── context/
    │   ├── OverlayLoaderContext.jsx      # Global blocking overlay loader state provider
    │   └── overlayLoaderContextValue.js  # Context object shared across hooks/components
    │
    ├── layouts/
    │   ├── MainLayout.jsx       # Global shell: Navbar, ErrorBoundary-wrapped Outlet, Footer, GuestPreferenceModal, title sync
    │   ├── AuthLayout.jsx       # Dedicated minimal auth shell for `/auth/*` and `/auth/oauth/callback`
    │   ├── AdminShell.jsx       # Persistent AdminSidebar shell for `/admin/*` management routes
    │   ├── DataManagementLayout.jsx # Shared table/filter/pagination shell for Admin & Organizer consoles
    │   └── ErrorLayout.jsx      # Dedicated 404 & `RouteErrorBoundary` fallback shell
    │
    ├── components/              # Shared reusable presentation and domain components
    │   ├── BulkActionBar.jsx    # Multi-select bulk actions bar for Admin & Organizer tables
    │   ├── ConfirmDialog.jsx    # Re-export / wrapper of accessible confirmation dialog
    │   ├── DatePicker.jsx       # Re-export of centralized viewport-adaptive custom DatePicker
    │   ├── Dropdown.jsx         # Re-export / wrapper of custom portal Dropdown
    │   ├── ErrorBoundary.jsx    # Component failure isolation preventing blank screens
    │   ├── FileUpload.jsx       # Re-export of custom drag-and-drop FileUpload
    │   ├── FilterBar.jsx        # Horizontal search/filter bar
    │   ├── Footer.jsx           # Global footer with permission-gated links & preference selectors
    │   ├── GuestPreferenceModal.jsx # Preferences dialog with live preview & auto-detection
    │   ├── GuestRoute.jsx       # Route guard redirecting authenticated users away from guest auth forms
    │   ├── Icon.jsx             # Cohesive SVG icon library
    │   ├── Modal.jsx            # Re-export / wrapper of accessible viewport-bounded Modal
    │   ├── Navbar.jsx           # Global header with navigation, auth controls, notification bell & preferences pill
    │   ├── NotificationPopup.jsx# Real-time dropdown popup for unread user notifications
    │   ├── PageLoader.jsx       # Centered route/section loading indicator
    │   ├── Pagination.jsx       # Server-side pagination controls
    │   ├── PasswordStrengthMeter.jsx # Wrapper for shared `zxcvbn` password strength indicator
    │   ├── PermissionToggle.jsx # Interactive matrix toggle delegating to `ui/Toggle`
    │   ├── ProtectedRoutes.jsx  # Role, permission & locked-organizer route guard
    │   ├── ScrollManager.jsx    # Window scroll restoration controller on navigation
    │   ├── StatCard.jsx         # Metric card for dashboard statistics
    │   ├── StatusTabs.jsx       # Tabbed filter bar for bookings and status lists
    │   ├── TicketPassCard.jsx   # Interactive digital ticket pass with QR code display
    │   ├── TimePicker.jsx       # Re-export of centralized custom TimePicker
    │   ├── Tooltip.jsx          # Re-export of centralized custom Tooltip
    │   ├── admin/
    │   │   ├── AdminCategoriesModal.jsx # Admin custom category review & editing modal
    │   │   └── AdminSidebar.jsx         # Persistent sidebar navigation for AdminShell
    │   └── events/
    │       ├── BasicInfoTab.jsx         # Event wizard Step 1 (Title, Categories, Tags, Type)
    │       ├── CardPreview.jsx          # Live event card preview
    │       ├── CategorySelector.jsx     # Global + custom category picker
    │       ├── CoverPreview.jsx         # Live event cover banner preview
    │       ├── DetailsTab.jsx           # Event wizard Step 2 (Schedule, Location, Venues)
    │       ├── EventGridCard.jsx        # Grid layout card with localized currency & timezone
    │       ├── EventListCard.jsx        # Horizontal list layout card
    │       ├── OrganizerVenuesManager.jsx # Reusable organizer venue CRUD drawer/modal
    │       ├── ReviewTab.jsx            # Attendee reviews & organizer preview step
    │       ├── SortableGalleryItem.jsx  # `@dnd-kit` drag-and-drop gallery image item
    │       ├── TicketsTab.jsx           # Ticket tiers, currency mode, waitlist & payout config
    │       ├── UploadBox.jsx            # Event media upload dropzone
    │       └── ui/
    │           └── RoundedDropdown.jsx  # Dropdown wrapper matching ticket styling
    │
    ├── ui/                      # Design system UI primitives & portal overlays
    │   ├── AvatarUpload.jsx     # Avatar upload & version-history selector
    │   ├── Button.jsx           # Primary/secondary button with built-in loading state
    │   ├── Checkbox.jsx         # Custom accessible checkbox
    │   ├── ConfirmDialog.jsx    # Confirmation modal built atop `ui/Modal`
    │   ├── DatePicker.jsx       # Portal-rendered, viewport-adaptive custom calendar dialog
    │   ├── Dropdown.jsx         # Portal-rendered dropdown with collision detection & keyboard nav
    │   ├── FileUpload.jsx       # Custom drag-and-drop / browse uploader
    │   ├── Form.jsx             # Custom accessible `<form noValidate>` validation wrapper
    │   ├── FormFieldError.jsx   # Inline accessible validation alert (`role="alert"`)
    │   ├── Input.jsx            # Styled input with custom number steppers
    │   ├── Modal.jsx            # Viewport-bounded portal dialog with scroll lock
    │   ├── MultiSelect.jsx      # Multi-option selector primitive
    │   ├── OverlayLoader.jsx    # Full-screen navigation/action overlay spinner
    │   ├── PasswordStrengthMeter.jsx # `zxcvbn`-backed password strength feedback
    │   ├── RadioGroup.jsx       # Accessible radio group
    │   ├── SaveButton.jsx       # Save action button with loading/saved states
    │   ├── SearchInput.jsx      # Styled search input with clear trigger
    │   ├── Select.jsx           # Single-select primitive wrapping `Dropdown`
    │   ├── Skeleton.jsx         # Loading placeholder skeletons
    │   ├── Switch.jsx           # Switch primitive delegating to `Toggle`
    │   ├── Textarea.jsx         # Controlled string-value textarea
    │   ├── TimePicker.jsx       # Portal-rendered custom time selector
    │   ├── Toast.jsx            # Notification toast primitive
    │   ├── Toggle.jsx           # Canonical accessible toggle primitive
    │   ├── Tooltip.jsx          # Portal-rendered, collision-detecting tooltip (`GlobalTooltip`)
    │   └── index.js             # UI primitives barrel export
    │
    ├── pages/                   # Top-level route views (all using `usePageTitle`)
    │   ├── Home.jsx             # Landing page: hero, categories, featured/upcoming events, live stats, newsletter
    │   ├── Events.jsx           # Filterable, searchable, sortable events catalog with semantic path routing
    │   ├── EventDetails.jsx     # Event details, schedule in viewer timezone, editions, reviews, waitlist, invite modal
    │   ├── Categories.jsx       # Category showcase and discovery
    │   ├── Booking.jsx          # Checkout, saved addresses, Razorpay/Stripe gateway checkout, auto-download PDF/HTML
    │   ├── MyBookings.jsx       # Ticket history, filters, QR pass viewer, PDF/HTML download, cancellations
    │   ├── Profile.jsx          # Authenticated profile editor & strictly read-only public profile viewer
    │   ├── UserSettings.jsx     # Account, Preferences, Notifications, Billing, Saved Addresses, Security (2FA/Passkeys/Sessions/OAuth)
    │   ├── Auth.jsx             # Sign In, Sign Up, 2FA challenge, Passkeys, Google OAuth & Suspension Appeal modal
    │   ├── OAuthCallback.jsx    # Google OAuth callback exchange & email OTP linking verification view
    │   ├── OrganizerApplication.jsx # Multi-step organizer onboarding with partial draft saving & registration payment
    │   ├── CreateEvent.jsx      # Multi-step event wizard with autosaved drafts & geocoding
    │   ├── OrganizerDashboard.jsx # Organizer KPIs, charts, 30-day activity feed, inline edit/delete & scanner links
    │   ├── OrganizerAttendees.jsx # Attendee roster, bulk actions, CSV export, email/in-app attendee messaging
    │   ├── TicketVerifier.jsx   # Gate QR verifier (camera/file/manual `jsqr`) & Gate Scanner Staff (`ScannerAccess`) manager
    │   ├── UserDashboard.jsx    # Attendee dashboard with saved events, active tickets, activity feed & charts
    │   ├── DashboardResolver.jsx# Role-aware dashboard router (`user`, `organizer`, `admin`/`headAdmin`)
    │   ├── Analytics.jsx        # Role-scoped analytics with 3 chart modes & timeframe filters
    │   ├── AdminDashboard.jsx   # Admin overview: KPIs, charts, recent admin actions & system alerts
    │   ├── AdminUserManagement.jsx # User directory, admin creation (Head Admin), role updates, suspension & appeal review
    │   ├── AdminPermissionManagement.jsx # 10-domain RBAC matrix (shared `user` role + per-account organizer/admin)
    │   ├── AdminEventManagement.jsx # Event moderation queue, preview modal, category/organizer filters & category modal
    │   ├── AdminOrganizerApplications.jsx # Organizer verification application review
    │   ├── AdminAttendeeManagement.jsx # Platform-wide attendee directory
    │   ├── AdminWebsiteSettings.jsx # PlatformSettings (Google OAuth, Razorpay/Stripe modes, payment methods, log retention & cleanup)
    │   ├── ErrorLogs.jsx        # 3-state (`pending`, `in_progress`, `resolved`) error log viewer with mark/preserve
    │   ├── AuditLogs.jsx        # Immutable audit log viewer with actor/action/resource filters & mark/preserve
    │   ├── Legal.jsx            # Privacy Policy, Terms of Service, Refund Policy
    │   ├── AboutProject.jsx     # Project background and capabilities
    │   ├── Features.jsx         # Platform feature overview
    │   ├── ArchitecturePage.jsx # Visual system architecture page
    │   └── NotFound.jsx         # 404 page
    │
    ├── sections/UserSettings/   # Modular tabs for UserSettings page
    │   ├── index.js
    │   ├── Sidebar.jsx
    │   ├── ProfileSection.jsx
    │   ├── OrganizationSection.jsx
    │   ├── AccountSection.jsx
    │   ├── NotificationSection.jsx
    │   ├── BillingSection.jsx
    │   └── SecuritySection.jsx  # Password change, TOTP 2FA, WebAuthn Passkeys, Google OAuth, Active Sessions
    │
    ├── store/                   # Redux Toolkit store and 20 domain slices
    │   ├── index.js             # Store configuration with combined reducers
    │   ├── auth/authSlice.js    # Sign-in, sign-up, 2FA, passkeys, OAuth exchange & suspension payload
    │   ├── user/userSlice.js    # Profile, avatar history, organizer profile, settings, billing, addresses, bookmarks, sessions
    │   ├── preferences/preferenceSlice.js # Language, Currency, Timezone, Theme, DateFormat, NumberFormat
    │   ├── events/eventsSlice.js         # Event catalog, detail views, reviews, waitlist, editions, organizer CRUD
    │   ├── events/eventFiltersSlice.js   # Filter state
    │   ├── events/eventDraftSlice.js     # Multi-step autosaved event draft state
    │   ├── venue/venueSlice.js           # Organizer venue CRUD
    │   ├── booking/bookingSlice.js       # Booking history, QR pass, cancellation, ticket verification
    │   ├── payment/paymentSlice.js       # Payment gateway config, Razorpay & Stripe order/verify state
    │   ├── category/categorySlice.js     # Category listings, custom proposals & scope review
    │   ├── notifications/notificationsSlice.js # Alerts, unread counts, SSE/WebRTC, newsletter
    │   ├── analytics/analyticsSlice.js   # Analytics snapshots & charts
    │   ├── upload/uploadSlice.js         # Image upload & deletion
    │   ├── organizer/organizerAttendeesSlice.js # Organizer attendee roster, bulk actions & messaging
    │   ├── admin/adminEventsSlice.js     # Admin event moderation state
    │   ├── admin/adminUsersSlice.js      # Admin user directory, suspensions & appeal review
    │   ├── admin/organizerApplicationsSlice.js # Admin organizer onboarding review
    │   ├── admin/permissionsSlice.js     # 10-domain RBAC matrix state
    │   ├── admin/adminAttendeesSlice.js  # Platform-wide attendee directory state
    │   ├── admin/auditLogsSlice.js       # Immutable audit logs & mark state
    │   └── error/errorSlice.js           # Error logs & 3-state resolution
    │
    ├── hooks/                   # Custom application hooks
    │   ├── useDataFilters.js    # Shared table search/filter/sort/pagination state
    │   ├── useErrorHandler.js   # API error toast handler
    │   ├── useNotifications.js  # Real-time SSE connection, unread counter & WebRTC signaling
    │   ├── usePageTitle.js      # Dynamic document title hook & `<PageTitle />`
    │   ├── usePayment.js        # Razorpay & Stripe checkout orchestration
    │   ├── usePreferences.js    # `t()`, currency/date/number formatters & preference mutations
    │   └── useSessionHeartbeat.js # Multi-tab session activity keeper
    │
    ├── utils/                   # Shared client helpers & formatters
    │   ├── buildUserForm.js     # Transforms user schema into structured form state
    │   ├── categoryCache.js     # 1-minute TTL category cache in sessionStorage
    │   ├── categoryIcons.js     # Category icon resolver (uploaded URL vs react-icons)
    │   ├── categoryUtils.js     # Category filtering & ranking helpers
    │   ├── categoryValidation.js # Single-type category name validator
    │   ├── currency.js          # `formatMoney`, `convertCurrency`, `fetchExchangeRates`, `numberFormat`
    │   ├── dateUtils.js         # Timezone-safe parsing, 42-cell calendar grid & 7 date formats
    │   ├── eventDisplay.js      # Location mode formatting, organizer fallback, rating & past-event helpers
    │   ├── footerNavigation.js  # Permission-aware footer destination builder
    │   ├── formValidation.js    # Custom `noValidate` form validation engine
    │   ├── i18n.js              # `t()` lookup & dynamic translation API hydration
    │   ├── loadRazorpay.js      # Dynamic Razorpay Checkout script loader
    │   ├── mediaUrl.js          # Resolves relative `/uploads/*` and Cloudinary URLs
    │   ├── notificationUrl.js   # Normalizes `VITE_API_URL` for SSE EventSource (`/api/notifications/stream`)
    │   ├── organizerLock.js     # 10-day organizer grace-period countdown & lock calculation
    │   ├── passwordStrength.js  # `zxcvbn`-backed strength & policy evaluation
    │   ├── permissions.js       # `hasPermission` / role hierarchy helpers
    │   ├── preferenceDatasets.js # Languages, Currencies, Timezones, Date/Number format datasets
    │   ├── routeLoaders.js      # React Router v6 route data loaders
    │   ├── routeTitles.js       # Centralized route-to-title registry
    │   ├── routeUtils.js        # Clean semantic path builders/parsers (no `?`, `#`, or `=`)
    │   ├── storage.js           # Safe sessionStorage/cookie persistence (never stores tokens in localStorage)
    │   ├── theme.js             # Light/Dark/System theme applicator & listener
    │   ├── timezone.js          # Canonical UTC -> viewer timezone schedule formatter
    │   └── usernameValidation.js # Canonical username policy & 60+ reserved names
    │
    └── locales/                 # Internationalization bundles
        ├── index.js             # Locale registry (eager `en` + dynamic Translation API hydration & JSON fallback)
        └── *.json               # 10 locale JSON bundles (`en`, `hi`, `es`, `fr`, `de`, `zh`, `ja`, `ar`, `pt`, `ru`)
```

---

### 1.3 Backend (`server/`)

```text
server/
├── package.json                 # Backend dependencies & scripts (`start`, `dev`, `test`, `db:reset`, `db:seed`, `db:seed:showcase`)
├── .env.example                 # Complete backend environment template
├── scripts/                     # Maintenance & seeding utilities (`dbReset.js`, `seedTestData.js`, `seedShowcaseData.js`)
├── tests/                       # 29 automated Node.js (`node:test`) backend test suites
└── src/
    ├── server.js                # Entry point: DB connect, initHeadAdmin, initCategories, log cleanup scheduler, graceful shutdown
    ├── app.js                   # Express app: trust proxy, CORS, raw webhook parser, security gateway, audit logger, `/api/*`, optional SPA serving
    │
    ├── config/
    │   ├── db.js                # MongoDB connection handler with test-isolation guards
    │   ├── env.js               # Environment loader & production JWT_SECRET validator
    │   ├── cloudinary.js        # Cloudinary SDK setup
    │   ├── razorpay.js          # Dual Test/Live Razorpay gateway factory
    │   ├── stripe.js            # Dual Test/Live Stripe REST Checkout & refund helpers
    │   ├── permissions.js       # Canonical 10-domain RBAC catalog & default/pending role maps
    │   ├── initCategories.js    # Idempotent curated single-type category seeder
    │   └── initHeadAdmin.js     # Idempotent singleton `headAdmin` bootstrapper
    │
    ├── models/                  # 19 Mongoose models
    │   ├── User.js              # Accounts, profiles, avatarHistory, sessions, settings, passkeys, suspensionAppeal
    │   ├── Event.js             # Events, slug collision engine, tickets, reviews, invitations, recurring editions
    │   ├── EventDraft.js        # Per-organizer autosaved event creation draft
    │   ├── Booking.js           # Ticket bookings, encrypted `qrToken`, `ticketCode`, check-in metadata, `historicalSnapshot`
    │   ├── BookingIntent.js     # Idempotent pre-booking intent for Razorpay & Stripe orders
    │   ├── Payment.js           # Razorpay & Stripe transactions, gatewayDetails, refunds, organizer registration payments
    │   ├── OrganizerPayout.js   # Verified organizer bank/UPI/linked payout preferences
    │   ├── Category.js          # Global and organizer/event-scoped single-type categories
    │   ├── Venue.js             # Reusable organizer venues with coordinates
    │   ├── Address.js           # User address schema
    │   ├── EventWaitlist.js     # FIFO waitlist queue for sold-out ticket tiers
    │   ├── Notification.js      # In-app alerts, read tracking & safe internal-navigation actions
    │   ├── NewsletterSubscriber.js # Guest & authenticated newsletter subscriptions with unsubscribe tokens
    │   ├── RolePermission.js    # Shared permissions matrix for `user` role
    │   ├── ScannerAccess.js     # Scoped gate scanner staff credentials (`temporary` | `permanent`)
    │   ├── AnalyticsSnapshot.js # Cached role-aware analytics rollups
    │   ├── AuditLog.js          # Immutable audit ledger with cleanup `isMarked` preservation
    │   ├── ErrorLog.js          # 3-state (`pending`, `in_progress`, `resolved`) error telemetry with `isMarked`
    │   └── PlatformSettings.js  # Global singleton settings (OAuth toggle, payment gateways/modes/methods, log retention)
    │
    ├── routes/                  # 16 Express API route modules
    │   ├── auth.routes.js       # /api/auth (login, register, 2FA, availability, suspension appeals, Google OAuth, Passkeys)
    │   ├── user.routes.js       # /api/users (me, public profile, avatars, settings, 2FA, passkeys, sessions, OAuth disconnect, billing, addresses, saved events, activity, draft/payout)
    │   ├── event.routes.js      # /api/events (semantic filters, CRUD, editions, reviews, waitlist, invites)
    │   ├── eventDraft.routes.js # /api/event-draft
    │   ├── booking.routes.js    # /api/bookings (my-bookings, organizer roster/bulk/message, verify-events, verify-ticket, pass, ticket PDF, cancel)
    │   ├── payment.routes.js    # /api/payments (config, create-order, verify, organizer-registration, webhook)
    │   ├── scanner.routes.js    # /api/scanners (gate scanner staff CRUD)
    │   ├── category.routes.js   # /api/categories
    │   ├── venue.routes.js      # /api/venues
    │   ├── analytics.routes.js  # /api/analytics
    │   ├── admin.routes.js      # /api/admin (overview, moderation, users, appeals, permissions, audit-logs, settings, log cleanup)
    │   ├── notification.routes.js # /api/notifications (newsletter, alerts, SSE stream, WebRTC signaling)
    │   ├── error.routes.js      # /api/errors
    │   ├── currency.routes.js   # /api/currency
    │   ├── translation.routes.js # /api/translations
    │   └── upload.routes.js     # /api/upload
    │
    ├── controllers/             # 17 request handler modules
    │   ├── auth.controller.js
    │   ├── oauth.controller.js
    │   ├── passkey.controller.js
    │   ├── user.controller.js
    │   ├── event.controller.js
    │   ├── eventDraft.controller.js
    │   ├── booking.controller.js
    │   ├── payment.controller.js
    │   ├── scanner.controller.js
    │   ├── waitlist.controller.js
    │   ├── category.controller.js
    │   ├── venue.controller.js
    │   ├── analytics.controller.js
    │   ├── admin.controller.js
    │   ├── notification.controller.js
    │   ├── error.controller.js
    │   └── upload.controller.js
    │
    ├── services/                # 7 business logic & external integration services
    │   ├── analytics.service.js     # Role-scoped metrics, trends & category aggregation
    │   ├── bookingEmail.service.js  # Transactional confirmation emails & ticket attachments
    │   ├── currency.service.js      # Exchange rate caching (24h TTL) & fallback conversion
    │   ├── geocoding.service.js     # Address-to-coordinates resolution
    │   ├── logCleanup.service.js    # Scheduled & manual log retention cleanup preserving marked logs
    │   ├── notification.service.js  # SSE pool, WebRTC rooms, reminder deduplication & newsletter dispatch
    │   └── translation.service.js   # Multi-provider translation (LibreTranslate, MyMemory, Lingva)
    │
    ├── middleware/              # 10 Express middlewares
    │   ├── auth.middleware.js         # `protect`: JWT verification, User & ScannerAccess hydration, `ACCOUNT_SUSPENDED`
    │   ├── optionalAuth.middleware.js # Non-blocking JWT hydration for public/shared routes
    │   ├── role.middleware.js         # Role authorization (`headAdmin` supreme bypass)
    │   ├── admin.middleware.js        # `adminOnly` (`admin`, `headAdmin`)
    │   ├── permission.middleware.js   # Granular 10-domain RBAC guard & organizer lock enforcement
    │   ├── audit.middleware.js        # Non-blocking `AuditLog` writer
    │   ├── securityGateway.middleware.js # `RateLimitRecord` distributed rate limiting, abuse probe blocker, prototype pollution & bounds guards
    │   ├── validation.middleware.js   # Request schema validation
    │   ├── multer.middleware.js       # Memory multipart upload filter
    │   └── error.middleware.js        # Global `errorHandler` & `ErrorLog` persistence
    │
    ├── utils/                   # 18 backend utility helpers
    │   ├── ApiError.js
    │   ├── ApiResponse.js
    │   ├── asyncHandler.js
    │   ├── authSession.js         # Deduplicated session creation, sanitization & cookie issuance
    │   ├── billingCrypto.js       # Postal/ZIP validation & billing helpers
    │   ├── categoryValidation.js  # Single-type category normalization
    │   ├── cookies.js             # `eh_auth_token` HTTP-only / `CROSS_SITE_COOKIES` cookie helpers
    │   ├── deviceParser.js        # User-Agent parser
    │   ├── eventLifecycle.js      # Canonical UTC timestamps, completion check & historicalSnapshot
    │   ├── generateTicketPdf.js   # Puppeteer PDF renderer with `.html` fallback
    │   ├── generateToken.js       # JWT signer with sessionId
    │   ├── logError.js            # Data-sanitized ErrorLog writer
    │   ├── organizerLock.js       # 10-day grace-period lock calculator
    │   ├── preferenceValidation.js # ISO language/currency/IANA timezone/dateFormat/numberFormat validator
    │   ├── sendEmail.js           # Email dispatcher (SendGrid/Brevo/Resend HTTPS APIs + Nodemailer SMTP)
    │   ├── ticketCrypto.js        # AES-256-GCM QR token encryption/decryption & `ticketCode` generator
    │   ├── totp.js                # RFC 6238 TOTP generator & verifier
    │   └── usernameValidation.js  # Canonical username rules & reserved route protection
    │
    └── templates/
        └── ticket.html          # Perforated ticket pass HTML template
```

---

## 2. Key Architectural Relationships & Data Flows

### 2.1 Preference System (Language, Currency, Timezone)
1. **Guest Flow:** `preferenceSlice` initializes from browser detection or persisted guest settings; updates via `GuestPreferenceModal` apply immediately across UI formatters and `i18n` translation hydration.
2. **Authenticated Flow:** On sign-in or `sessionLoader`, `/api/users/me` hydrates `User.settings.preferences` (`language`, `currency`, `timezone`, `theme`, `dateFormat`, `numberFormat`). Mutations dispatch `PUT /api/users/settings`, validated by `preferenceValidation.js`.

### 2.2 Global Dropdown & Custom UI Controls
- `ui/Dropdown.jsx` renders popups via `createPortal` into `document.body` with `position: fixed` collision detection, keyboard navigation, and searchable mode (`>= 20` options).
- `ui/DatePicker.jsx`, `ui/TimePicker.jsx`, `ui/FileUpload.jsx`, `ui/Tooltip.jsx`, `ui/Modal.jsx`, and `ui/Form.jsx` eliminate all native uncustomizable `<select>`, `<input type="date">`, native time/file pickers, and browser validation bubbles.

### 2.3 Authentication, Passkeys, Google OAuth & Session Tracking
- Successful Password, TOTP 2FA, WebAuthn Passkey (`/api/auth/passkey/authenticate`), or Google OAuth (`/api/auth/oauth/exchange`) sign-ins invoke `issueUserAuthSession()`, issuing a signed JWT in both the `eh_auth_token` HTTP-only cookie and response payload (`sessionStorage` + `x-session-id` header).
- Active sessions are deduplicated by `sessionId` or `(browser, os, device, ip)` and revocable individually or across all other devices via `/api/users/sessions*`.

### 2.4 Major Route Ownership & Access Matrix

| Route | View Component | Protected? | Allowed Roles / Permissions | Key API Endpoint(s) |
| :--- | :--- | :--- | :--- | :--- |
| `/` | `Home.jsx` | No | Public / Guest | `/api/events/featured`, `/api/events/upcoming`, `/api/events/stats`, `/api/categories` |
| `/events`, `/events/filter/*` | `Events.jsx` | No | Public / Guest | `/api/events`, `/api/events/filter/*` |
| `/events/:eventId`, `/events/detail/:eventId` | `EventDetails.jsx` | No | Public (or invited/owner for private) | `/api/events/:id`, `/api/events/:id/reviews*`, `/api/events/:id/waitlist*` |
| `/categories` | `Categories.jsx` | No | Public / Guest | `/api/categories` |
| `/auth`, `/auth/:mode` | `Auth.jsx` | Guest Only | Unauthenticated | `/api/auth/login`, `/api/auth/register`, `/api/auth/passkey/*`, `/api/auth/suspension-*` |
| `/auth/oauth/callback/*` | `OAuthCallback.jsx` | No | OAuth Redirect | `/api/auth/oauth/exchange`, `/api/auth/oauth/verify-connect-otp` |
| `/booking/:id` | `Booking.jsx` | Yes | `bookings_create` | `/api/payments/config`, `/api/payments/create-order`, `/api/payments/verify` |
| `/mybookings`, `/my-bookings` | `MyBookings.jsx` | Yes | `bookings_view` | `/api/bookings/my-bookings`, `/api/bookings/:id/pass`, `/api/bookings/:id/ticket`, `/api/bookings/:id/cancel` |
| `/profile`, `/profile/section/:section` | `Profile.jsx` | Yes | `user`, `organizer`, `admin`, `headAdmin` | `/api/users/me`, `/api/users/profile` |
| `/profile/:identifier` | `Profile.jsx` | No | Public (Read-only) | `/api/users/profile/:identifier` |
| `/settings`, `/settings/section/:section` | `UserSettings.jsx` | Yes | `user`, `organizer`, `admin`, `headAdmin` | `/api/users/settings`, `/api/users/security/*`, `/api/users/sessions*`, `/api/users/billing`, `/api/users/addresses*` |
| `/organizer-application` | `OrganizerApplication.jsx` | Yes | `user`, `organizer` (`organizers_apply`) | `/api/users/organizer-application/draft`, `/api/payments/organizer-registration/*` |
| `/create-event` | `CreateEvent.jsx` | Yes | `events_create` | `/api/event-draft`, `/api/events`, `/api/venues/*` |
| `/attendees` | `OrganizerAttendees.jsx` | Yes | `bookings_status` or `bookings_manage` | `/api/bookings/organizer`, `/api/bookings/organizer/bulk`, `/api/bookings/organizer/message` |
| `/verify-ticket` | `TicketVerifier.jsx` | Yes | `bookings_status`, `bookings_manage`, or `ticket_verify` (`scanner`) | `/api/bookings/organizer/verify-events`, `/api/bookings/verify-ticket`, `/api/scanners/*` |
| `/dashboard` | `DashboardResolver.jsx` | Yes | `user`, `organizer`, `admin`, `headAdmin` | Role-resolved dashboard |
| `/analytics` | `Analytics.jsx` | Yes | `analytics_view` | `/api/analytics` |
| `/admin/users` | `AdminUserManagement.jsx` | Yes | `users_view` or `users_manage` | `/api/admin/users*`, `/api/admin/suspension-appeals`, `/api/admin/users/:id/appeal` |
| `/admin/permissions` | `AdminPermissionManagement.jsx` | Yes | `permissions_manage` | `/api/admin/permissions*` |
| `/admin/events` | `AdminEventManagement.jsx` | Yes | `events_manage` or `events_approve` | `/api/admin/events*`, `/api/categories*` |
| `/admin/applications` | `AdminOrganizerApplications.jsx` | Yes | `organizers_manage` or `organizers_approve` | `/api/admin/organizers/applications*` |
| `/admin/attendees` | `AdminAttendeeManagement.jsx` | Yes | `bookings_manage` | `/api/admin/attendees` |
| `/admin/settings`, `/admin/website-settings` | `AdminWebsiteSettings.jsx` | Yes | `settings_manage` or `permissions_manage` | `/api/admin/settings`, `/api/admin/logs/cleanup*` |
| `/admin/error-logs` | `ErrorLogs.jsx` | Yes | `error_logs_view` | `/api/errors*` |
| `/admin/audit-logs` | `AuditLogs.jsx` | Yes | `audit_logs_view` | `/api/admin/audit-logs*` |

---

### 2.5 Security Gateway & Database Persistence Invariants
- For multi-tier defense-in-depth, distributed MongoDB TTL rate limiting (`RateLimitRecord`), prototype pollution protection, and username enumeration defense, see [docs/SECURITY_GATEWAY.md](SECURITY_GATEWAY.md).
- Normal startup is strictly non-destructive (`initHeadAdmin` and `initCategories` are idempotent). Automated tests are strictly isolated to `eventdb_test` / `MONGO_URI_TEST`.
