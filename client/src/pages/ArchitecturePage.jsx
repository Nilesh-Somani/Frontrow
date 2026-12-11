import { Link } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  ArrowRightIcon,
  CodingIcon,
  GlobeIcon,
  NotificationIcon,
  SecureIcon,
} from "../components/Icon";

const ARCHITECTURE_LAYERS = [
  {
    id: "frontend",
    layer: "Layer 01 · Client SPA",
    title: "Frontend Layer",
    summary:
      "Responsive React 19 single-page application bundled with Vite (Rolldown) for rapid route transitions and lean vendor payloads.",
    icon: CodingIcon,
    accent: "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
    stack: ["React 19", "Vite (Rolldown)", "React Router v6", "Redux Toolkit", "Tailwind CSS v4", "Axios"],
    points: [
      {
        heading: "Code Splitting & Vendor Chunking",
        detail:
          "Route-level React.lazy splitting paired with manual Rollup/Rolldown vendor chunks (vendor-react, vendor-redux, vendor-webauthn, vendor-jsqr, vendor-icons) in client/vite.config.js.",
      },
      {
        heading: "Data-Aware Routing & Guards",
        detail:
          "React Router v6 createBrowserRouter with route loaders (sessionLoader, homeLoader, eventsLoader, eventDetailLoader) and role-, permission-, and profile-lock-aware ProtectedRoute guards.",
      },
      {
        heading: "State, UI Primitives & HTTP Interceptors",
        detail:
          "Redux Toolkit slices synchronize auth, theme, currency, and language preferences; custom accessible UI primitives (Modal, Dropdown, DatePicker, TimePicker, MultiSelect, Tooltip) and credentialed Axios interceptors manage API lifecycle.",
      },
    ],
  },
  {
    id: "backend",
    layer: "Layer 02 · API & Data Engine",
    title: "Backend & Persistence",
    summary:
      "Modular Node.js ESM + Express service backed by MongoDB and Mongoose 8 with concurrency-safe inventory and automated security gates.",
    icon: SecureIcon,
    accent: "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
    stack: ["Node.js ESM", "Express", "MongoDB", "Mongoose 8", "SecurityGateway", "auditLogger"],
    points: [
      {
        heading: "Atomic Seat Reservation Engine",
        detail:
          "Conditional MongoDB $inc and $elemMatch updates enforce available capacity atomically during booking and restore seats on cancellation without overselling.",
      },
      {
        heading: "SecurityGateway Defense Layer",
        detail:
          "Middleware enforces scoped rate limiting (per-route, login IP, and target hash), rejects prototype-pollution payloads, and detects abusive scan probe patterns.",
      },
      {
        heading: "Audit Trails & 3-State ErrorLog Lifecycle",
        detail:
          "auditLogger records mutations safely across slug and ObjectId routes, while ErrorLog tracks incidents through pending → in_progress → resolved states with log marking and retention cleanup.",
      },
    ],
  },
  {
    id: "integrations",
    layer: "Layer 03 · Services & Real-Time",
    title: "Real-Time, Payments, Media & Docs",
    summary:
      "Event-driven streams, dual payment gateways, encrypted admission passes, media CDN storage, and global localization pipelines.",
    icon: NotificationIcon,
    accent: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
    stack: ["SSE Stream", "WebRTC Signal", "Razorpay & Stripe", "Cloudinary", "Puppeteer", "ticketCrypto"],
    points: [
      {
        heading: "Persistent SSE & WebRTC Signaling",
        detail:
          "Real-time Server-Sent Events (/api/notifications/stream) deliver live alerts and updates alongside peer signaling endpoints (/api/notifications/signal).",
      },
      {
        heading: "Razorpay & Stripe Fulfillment",
        detail:
          "Supports Razorpay orders with raw-body HMAC webhook verification as well as Stripe Checkout sessions and automated gateway refunds.",
      },
      {
        heading: "Encrypted Passes, Media & Global Caching",
        detail:
          "Cloudinary hosts uploaded banners and avatars; Puppeteer renders PDF tickets (with an automatic .html pass fallback) embedding AES-256-GCM ticketCrypto QR payloads, while LibreTranslate and currency rate caches power global localization.",
      },
    ],
  },
  {
    id: "deployment",
    layer: "Layer 04 · Cloud Infrastructure",
    title: "Cloud Deployment",
    summary:
      "Flexible production blueprints supporting split edge static hosting or single-container Docker with built-in Chromium.",
    icon: GlobeIcon,
    accent: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
    stack: ["render.yaml", "Dockerfile", "Chromium", "Express SPA Fallback", "/api/health"],
    points: [
      {
        heading: "Render Blueprint (Split Architecture)",
        detail:
          "render.yaml provisions a Static Site client (frontrow-web with SPA rewrite rules) paired with a Node Web Service API (frontrow-api) configured for cross-site HTTP-only cookies and proxy trust.",
      },
      {
        heading: "Single-Container Docker Option",
        detail:
          "Root Dockerfile (node:20-bookworm-slim) pre-installs Chromium OS libraries for full Puppeteer PDF generation, builds client/dist, and runs Express with SERVE_CLIENT=true SPA fallback.",
      },
      {
        heading: "Readiness Probes & Graceful Shutdown",
        detail:
          "GET /api/health reports service readiness for orchestrator health checks while server signal handlers coordinate clean connection draining on shutdown.",
      },
    ],
  },
];

export default function ArchitecturePage() {
  usePageTitle("System Architecture");

  return (
    <main className="flex-1 bg-gray-50 dark:bg-gray-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        {/* Intro Header */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs p-6 sm:p-8 md:p-10">
          <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-purple-600 dark:text-purple-400">
            System Architecture
          </p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            A modular full-stack platform with clear service boundaries.
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-gray-600 dark:text-gray-300">
            Frontrow separates presentation, state management, domain API controllers, cryptographic pass utilities, and
            cloud runtime configuration so ticketing concurrency, security enforcement, and global localization scale cleanly.
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            {["React 19 + Vite", "Node.js ESM + Express", "MongoDB + Mongoose 8", "SSE + WebRTC", "AES-256-GCM QR", "Render & Docker"].map(
              (chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-750 px-3 py-1 text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  {chip}
                </span>
              )
            )}
          </div>
        </section>

        {/* 4 Architecture Layers */}
        <div className="space-y-6">
          {ARCHITECTURE_LAYERS.map((section) => {
            const SectionIcon = section.icon;
            return (
              <section
                key={section.id}
                className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs p-6 sm:p-8"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-700 pb-5">
                  <div className="flex items-start gap-4">
                    <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${section.accent}`}>
                      <SectionIcon size={21} />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
                        {section.layer}
                      </p>
                      <h2 className="mt-0.5 text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">
                        {section.title}
                      </h2>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 sm:justify-end">
                    {section.stack.map((tech) => (
                      <span
                        key={tech}
                        className="rounded-md bg-gray-100 dark:bg-gray-750 border border-gray-200 dark:border-gray-600 px-2.5 py-1 text-[11px] font-mono text-gray-700 dark:text-gray-300"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="mt-4 text-sm sm:text-base text-gray-600 dark:text-gray-300 leading-relaxed">
                  {section.summary}
                </p>

                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  {section.points.map((pt) => (
                    <div
                      key={pt.heading}
                      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-750 p-4"
                    >
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {pt.heading}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm leading-6 text-gray-600 dark:text-gray-300">
                        {pt.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* Footer Links */}
        <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Explore how these layers surface as user-facing capabilities or review operational FAQ details.
          </p>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/features"
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition-colors"
            >
              <span>Platform Features</span>
              <ArrowRightIcon size={15} />
            </Link>
            <Link
              to="/about-project/section/faq"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors"
            >
              <span>FAQ</span>
            </Link>
            <Link
              to="/privacy"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors"
            >
              <span>Privacy &amp; Legal</span>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
