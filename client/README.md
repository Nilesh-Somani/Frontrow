# Frontrow Client

The frontend single-page application for **Frontrow**, built with **React 19**, **Vite (Rolldown)**, **React Router v6**, **Redux Toolkit**, and **Tailwind CSS v4**.

## Live Demo

- **Live Frontend App (Render Static Site):** [https://frontrow-web-ti7x.onrender.com](https://frontrow-web-ti7x.onrender.com)
- **Live Backend API (Render Web Service):** [https://frontrow-api-rzjj.onrender.com](https://frontrow-api-rzjj.onrender.com) (`VITE_API_URL=https://frontrow-api-rzjj.onrender.com`)
- **API Health Check:** [https://frontrow-api-rzjj.onrender.com/api/health](https://frontrow-api-rzjj.onrender.com/api/health)

> *Note: The backend runs on a Render Free Web Service, so the first API request after 15 minutes of inactivity may take ~30–50 seconds to wake.*

---

## Tech Stack

- **UI Library:** React 19 (`react ^19.2.0`, `react-dom ^19.2.0`)
- **Bundler:** Vite (`npm:rolldown-vite@7.2.5`) with `@vitejs/plugin-react`
- **Routing:** React Router v6 (`react-router-dom ^6.22.0`) using `createBrowserRouter` and route loaders
- **State Management:** Redux Toolkit (`@reduxjs/toolkit`, `react-redux`)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`, `@tailwindcss/postcss`) with semantic CSS theme tokens (`light` / `dark` / `system`)
- **Icons & Utilities:** `lucide-react`, `@heroicons/react`, `react-icons`, `@dnd-kit/*`, `@simplewebauthn/browser`, `jsqr`, `zxcvbn`, `axios`
- **Testing & Linting:** Node.js native test runner (`node:test` & `node:assert/strict`), ESLint 9

---

## Architecture & Directory Overview

- `src/api/axios.js` — Pre-configured Axios client with `withCredentials: true`, bearer token attachment, `x-session-id` header tracking, and 401/429 response handling.
- `src/ui/` — Custom reusable UI primitives (`Button`, `SaveButton`, `Input`, `SearchInput`, `Select`, `MultiSelect`, `Dropdown`, `Checkbox`, `RadioGroup`, `Switch`, `Toggle`, `Textarea`, `DatePicker`, `TimePicker`, `FileUpload`, `AvatarUpload`, `Modal`, `ConfirmDialog`, `Toast`, `Tooltip`, `OverlayLoader`, `PasswordStrengthMeter`, `Skeleton`, `Form`).
- `src/components/` — Domain components (navbar, footer, event cards/wizard tabs, admin sidebar, route guards `ProtectedRoute` and `GuestRoute`, QR pass cards).
- `src/layouts/` — Route shells (`MainLayout`, `AuthLayout`, `AdminShell`, `DataManagementLayout`, `ErrorLayout`).
- `src/pages/` & `src/sections/` — Code-split pages and modular settings sections.
- `src/store/` — Redux Toolkit slices for auth, events, event drafts, filters, bookings, payments, notifications, preferences, organizer, admin, analytics, categories, venues, and errors.
- `src/hooks/` — Custom hooks including `useNotifications` (SSE + WebRTC signaling), `usePayment`, `useSessionHeartbeat`, `usePreferences`, `useDataFilters`, `usePageTitle`, and `useErrorHandler`.
- `src/locales/` — Localized JSON message bundles (`en`, `hi`, `es`, `fr`, `de`, `ja`, `zh`, `ar`, `pt`, `ru`).
- `tests/` — Automated unit and regression test suites run via `node:test`.

---

## Key Routes (`src/App.jsx`)

- **Public:** `/`, `/section/:section`, `/events`, `/events/detail/:eventId`, `/events/:eventId`, `/categories`, `/about-project`, `/features`, `/architecture`, `/privacy`, `/terms`, `/refund`, `/profile/:identifier`
- **Auth (`AuthLayout`):** `/auth`, `/auth/:mode`, `/auth/oauth/callback`
- **Authenticated User:** `/dashboard`, `/profile`, `/settings`, `/booking/:id`, `/mybookings` (and `/my-bookings`), `/organizer-application`
- **Organizer & Gate Scanner:** `/create-event`, `/attendees`, `/verify-ticket`, `/analytics`
- **Admin:** `/admin/users`, `/admin/permissions`, `/admin/events`, `/admin/applications`, `/admin/attendees`, `/admin/error-logs`, `/admin/audit-logs`, `/admin/settings` (and `/admin/website-settings`)

---

## Environment Variables (`client/.env`)

Copy `client/.env.example` to `client/.env`:

```env
# Backend API origin without trailing /api (axios.js strips trailing /api if present).
# Leave unset in production for same-origin deployments (falls back to window.location.origin).
VITE_API_URL=http://localhost:5000

# Razorpay public key used by checkout
VITE_RAZORPAY_KEY_ID=rzp_test_placeholder_key
```

---

## Scripts

Run inside `client/` (or from root with `--prefix client`):

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite development server (default `http://localhost:5173`) |
| `npm run build` | Build production bundle into `client/dist/` |
| `npm run preview` | Preview the built `client/dist/` bundle locally |
| `npm run lint` | Run ESLint across the client source tree |
| `npm test` | Run client test suites with `node --test tests/**/*.test.js` |

---

## Deployment (Render Static Site SPA Rewrite)

When deploying `client/` as a Render Static Site (configured in [`../render.yaml`](../render.yaml)):
- **Root Directory:** `client`
- **Build Command:** `npm install && npm run build`
- **Publish Directory:** `dist`
- **SPA Rewrite Rule:** Add a rewrite rule from `/*` to `/index.html` so deep links (such as `/events/detail/:eventId`, `/auth/oauth/callback`, and `/admin/*`) resolve through React Router instead of returning 404s.
- **Environment:** Set `VITE_API_URL` to your deployed backend origin (for example `VITE_API_URL=https://frontrow-api-rzjj.onrender.com`). For single-container Docker deployments (`SERVE_CLIENT=true`), leave `VITE_API_URL` unset so requests default to `window.location.origin`.
