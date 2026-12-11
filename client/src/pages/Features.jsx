import { Link } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  ArrowRightIcon,
  BookingsIcon,
  CheckIcon,
  ExploreIcon,
  OrganizerIcon,
  SecureIcon,
} from "../components/Icon";

const FEATURE_DOMAINS = [
  {
    id: "discovery",
    eyebrow: "01 · Attendee Experience",
    title: "Discovery & Personalization",
    description:
      "Built for fast, shareable exploration across cities, categories, and global audiences without query-string clutter.",
    icon: ExploreIcon,
    accent: "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
    items: [
      {
        name: "Semantic Filter URLs",
        detail: "Clean path-based filters for category, city, tag, date range, search query, and sorting across events and bookings.",
      },
      {
        name: "10-Language i18n & Translation",
        detail: "Full UI localization across 10 languages (en, es, fr, de, hi, ar, ja, zh, pt, ru) with LibreTranslate integration.",
      },
      {
        name: "Live & Fixed Multi-Currency",
        detail: "Switch display currencies using cached live exchange rates or fixed conversion mode, paired with timezone-accurate schedules.",
      },
      {
        name: "Bookmarks, Reviews & Waitlist Alerts",
        detail: "Save favorite listings, read verified attendee reviews, and receive real-time SSE notifications for updates.",
      },
    ],
  },
  {
    id: "ticketing",
    eyebrow: "02 · Checkout & Admission",
    title: "Ticketing, Payments & Passes",
    description:
      "Concurrency-safe seat reservations with dual payment gateways, instant pass generation, and self-service cancellations.",
    icon: BookingsIcon,
    accent: "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
    items: [
      {
        name: "Razorpay & Stripe Dual Mode",
        detail: "Integrated Razorpay orders (with raw-body HMAC webhook fulfillment) alongside Stripe Checkout and refund pipelines.",
      },
      {
        name: "Free Bookings & Saved Billing Addresses",
        detail: "Zero-payment instant confirmation for free events and reusable encrypted billing profiles at checkout.",
      },
      {
        name: "Waitlist & Self-Service Cancellations",
        detail: "Join waitlists on sold-out events or cancel bookings from My Bookings with atomic seat restoration and gateway refunds.",
      },
      {
        name: "Encrypted QR Passes & PDF/HTML Tickets",
        detail: "Every booking generates an AES-256-GCM encrypted QR code and downloadable Puppeteer PDF admission pass (with HTML fallback).",
      },
    ],
  },
  {
    id: "organizer",
    eyebrow: "03 · Publishing & Venue Operations",
    title: "Organizer Studio & Gate Ops",
    description:
      "End-to-end event lifecycle tooling from draft creation and venue geocoding to live door check-in.",
    icon: OrganizerIcon,
    accent: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
    items: [
      {
        name: "Event Drafts, Recurring Editions & Private Invites",
        detail: "Iterate privately in drafts, schedule multi-date recurring editions, or restrict visibility with private invitation links.",
      },
      {
        name: "Multi-Venue Support & Geocoding",
        detail: "Manage physical, online, and hybrid venues with address geocoding, capacity tiers, and organizer profile verification.",
      },
      {
        name: "Organizer Analytics & CSV Export",
        detail: "Track revenue, ticket velocity, attendance rates, and booking statuses with one-click attendee CSV exports.",
      },
      {
        name: "Gate QR Scanner Staff Access",
        detail: "Provision temporary event-scoped or permanent scanner staff accounts for camera and manual QR check-in at venue gates.",
      },
    ],
  },
  {
    id: "security",
    eyebrow: "04 · Trust & Platform Control",
    title: "Security, RBAC & Governance",
    description:
      "Defense-in-depth authentication, granular access control across roles, and full operational observability.",
    icon: SecureIcon,
    accent: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
    items: [
      {
        name: "Passkeys, TOTP 2FA & Google OAuth",
        detail: "Passwordless WebAuthn Passkeys, authenticator-app TOTP codes, Google OAuth, and remote active session revocation.",
      },
      {
        name: "Dynamic RBAC Permission Matrix",
        detail: "Fine-grained capability permissions managed centrally for user, organizer, admin, headAdmin, and scanner accounts.",
      },
      {
        name: "Audit Trails & 3-State Error Logs",
        detail: "Immutable request audit logging paired with pending / in_progress / resolved error triage, log marking, and cleanup rules.",
      },
      {
        name: "Transparent Suspensions & Recovery Appeals",
        detail: "Suspended accounts surface their exact suspension reason and support self-service recovery appeals for admin review.",
      },
    ],
  },
];

export default function Features() {
  usePageTitle("Features");

  return (
    <main className="flex-1 bg-gray-50 dark:bg-gray-900">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
        {/* Header */}
        <section className="text-center max-w-3xl mx-auto">
          <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-purple-600 dark:text-purple-400">
            Platform Features
          </p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Everything needed to run a modern events ecosystem.
          </h1>
          <p className="mt-4 text-base sm:text-lg text-gray-600 dark:text-gray-300 leading-relaxed">
            From semantic event discovery and multi-currency ticketing to organizer analytics, gate scanner staff ops,
            and Passkey-secured governance.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/events"
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition-colors"
            >
              <span>Browse Events</span>
              <ArrowRightIcon size={15} />
            </Link>
            <Link
              to="/architecture"
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-750 px-4 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 transition-colors"
            >
              <span>View Architecture</span>
            </Link>
            <Link
              to="/about-project/section/faq"
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-750 px-4 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 transition-colors"
            >
              <span>Read FAQ</span>
            </Link>
          </div>
        </section>

        {/* 4 Domain Cards */}
        <section className="grid gap-6 lg:grid-cols-2">
          {FEATURE_DOMAINS.map((domain) => {
            const DomainIcon = domain.icon;
            return (
              <article
                key={domain.id}
                className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 sm:p-8 shadow-xs flex flex-col"
              >
                <div className="flex items-start gap-4">
                  <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${domain.accent}`}>
                    <DomainIcon size={21} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
                      {domain.eyebrow}
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-gray-900 dark:text-gray-100">
                      {domain.title}
                    </h2>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-6 text-gray-600 dark:text-gray-300">
                  {domain.description}
                </p>

                <ul className="mt-6 space-y-3.5 flex-1">
                  {domain.items.map((item) => (
                    <li
                      key={item.name}
                      className="flex items-start gap-3 rounded-xl border border-gray-100 dark:border-gray-700/80 bg-gray-50/80 dark:bg-gray-750 p-3.5"
                    >
                      <span className="mt-0.5 w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                        <CheckIcon size={13} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          {item.name}
                        </h3>
                        <p className="mt-1 text-xs sm:text-sm leading-5 text-gray-600 dark:text-gray-300">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </section>

        {/* Subtle Footer CTA */}
        <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              Want to inspect how these capabilities are wired under the hood?
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              Explore Frontrow&apos;s modular frontend, atomic MongoDB reservation engine, real-time SSE streams, and Render/Docker deployment setup.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/architecture"
              className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 px-4 py-2 text-sm font-semibold text-white transition-colors"
            >
              <span>System Architecture</span>
              <ArrowRightIcon size={15} />
            </Link>
            <Link
              to="/about-project/section/faq"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors"
            >
              <span>FAQ</span>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
