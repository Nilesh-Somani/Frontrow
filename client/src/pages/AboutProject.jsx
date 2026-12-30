import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { parseSectionFromPath } from "../utils/routeUtils";
import { getScrollBehavior } from "../utils/scroll";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  AuthAdminIcon,
  AuthUserIcon,
  BrandIcon,
  OrganizerIcon,
  QrScanIcon,
} from "../components/Icon";

const ROLE_CARDS = [
  {
    role: "Attendees (user)",
    title: "Discover & Book",
    badge: "user",
    icon: AuthUserIcon,
    accent: "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
    body: "Browse semantic category and city filters, compare prices in your preferred currency, join waitlists, save billing addresses, and get instant encrypted QR + PDF/HTML passes.",
  },
  {
    role: "Organizers (organizer)",
    title: "Publish & Manage",
    badge: "organizer",
    icon: OrganizerIcon,
    accent: "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
    body: "Launch public or invite-only events, save drafts, schedule recurring editions, geocode multi-venue locations, export attendee CSVs, and provision gate scanner credentials.",
  },
  {
    role: "Administrators (admin & headAdmin)",
    title: "Govern & Moderate",
    badge: "admin · headAdmin",
    icon: AuthAdminIcon,
    accent: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
    body: "Review organizer applications, approve or moderate listings, tune dynamic RBAC permissions, inspect immutable audit trails, triage 3-state error logs, and review suspension appeals.",
  },
  {
    role: "Gate Staff (scanner)",
    title: "Verify at the Door",
    badge: "scanner",
    icon: QrScanIcon,
    accent: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
    body: "Sign in with dedicated temporary event-scoped or permanent gate passcodes to decrypt AES-256-GCM QR passes via camera or manual entry with zero access to full organizer billing or settings.",
  },
];

const QUICK_LINKS = [
  { label: "Explore Features", to: "/features", description: "4 core domains across ticketing, studio ops & RBAC" },
  { label: "System Architecture", to: "/architecture", description: "React 19, Express, MongoDB, SSE, WebRTC & Docker" },
  { label: "Browse Events", to: "/events", description: "Discover live, online, and hybrid experiences" },
  { label: "Become an Organizer", to: "/organizer-application", description: "Apply to host and ticket your own events" },
  { label: "Privacy & Legal", to: "/privacy", description: "Privacy controls, terms of service & refund policy" },
];

const FAQ_ITEMS = [
  {
    question: "How do I book tickets and receive my admission pass?",
    answer:
      "Select an event, choose your ticket tier and quantity, and complete checkout using Razorpay, Stripe, or instant free-booking confirmation (with optional saved billing addresses). Once confirmed, Frontrow immediately issues an AES-256-GCM encrypted QR admission pass along with a downloadable PDF ticket (plus an HTML fallback pass) accessible anytime from My Bookings.",
  },
  {
    question: "How do booking cancellations, seat restoration, and refunds work?",
    answer:
      "You can cancel eligible bookings directly from the My Bookings page. Cancellations trigger an atomic seat inventory update that restores seats back to the event pool immediately, and paid orders initiate a refund back to your original Razorpay or Stripe payment method (typically settling in 5–7 business days). If an organizer cancels an event, affected attendees receive a 100% refund.",
  },
  {
    question: "What are waitlists, recurring event editions, and private invitations?",
    answer:
      "When an event sells out, attendees can join the built-in waitlist to be notified if seats open up via cancellations or capacity increases. Organizers can also publish recurring event editions across multiple dates and create private, invite-only events accessible exclusively through dedicated invitation links.",
  },
  {
    question: "How do I become an Event Organizer, and what is the 10-day profile grace/lock rule?",
    answer:
      "Submit an application from the Become an Organizer page with your organization and payout details. Once approved by administrators, organizers can save event drafts, configure multi-venue coordinates with geocoding, and publish events. If an organizer account has an incomplete required profile, a 10-day completion grace period applies—after 10 days without completion and approval, the account is restricted to guest-only access until the organizer profile is completed and verified.",
  },
  {
    question: "How does Gate Scanner Staff access work for checking in QR tickets?",
    answer:
      "Organizers can generate dedicated Gate Scanner Staff credentials from the Ticket Verifier studio—either temporary passcodes scoped to a single event and gate label with an expiration window, or permanent staff scanners. At the venue, staff scan attendee QR passes with the built-in camera scanner or enter ticket codes manually; the backend verifies the AES-256-GCM encrypted payload and prevents duplicate check-ins.",
  },
  {
    question: "What account security and privacy controls does Frontrow support?",
    answer:
      "Frontrow supports passwordless WebAuthn Passkeys, TOTP Two-Factor Authentication (authenticator apps), and Google OAuth alongside bcrypt-hashed passwords and HTTP-only session cookies. In Settings, you can inspect and revoke active device sessions remotely and configure granular visibility toggles for your public profile, email address, phone number, and newsletter preferences.",
  },
  {
    question: "How does Frontrow handle account suspensions and recovery appeals?",
    answer:
      "If an account is suspended for policy or security reasons, Frontrow clearly displays the suspension reason rather than failing silently. Suspended users can submit a self-service recovery appeal explaining the context, which administrators can review directly in User Management to restore access when appropriate.",
  },
  {
    question: "Does Frontrow support multiple languages, currencies, and timezones?",
    answer:
      "Yes. The interface supports 10 languages (English, Spanish, French, German, Hindi, Arabic, Japanese, Chinese, Portuguese, and Russian) with automatic LibreTranslate support for dynamic content, live and fixed multi-currency conversion powered by cached exchange rates, and timezone-aware event schedules displayed accurately for attendees.",
  },
];

export default function AboutProject() {
  usePageTitle("About Project");
  const location = useLocation();
  const faqRef = useRef(null);
  const [openIndex, setOpenIndex] = useState(0);

  useEffect(() => {
    const section = parseSectionFromPath(location.pathname);
    const shouldScrollToFaq =
      section === "faq" ||
      location.pathname.includes("/faq") ||
      location.hash === "#faq";

    if (shouldScrollToFaq && faqRef.current) {
      const timer = setTimeout(() => {
        faqRef.current?.scrollIntoView({ behavior: getScrollBehavior("smooth"), block: "start" });
      }, 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [location.pathname, location.hash]);

  return (
    <div className="flex-1 bg-gray-50 dark:bg-gray-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
        {/* Hero & Overview Card */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs p-6 sm:p-8 md:p-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-200 dark:border-purple-800/60 bg-purple-50 dark:bg-purple-950/50 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-purple-700 dark:text-purple-300">
            <BrandIcon size={14} />
            <span>About the project</span>
          </div>

          <h1 className="mt-5 text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Frontrow — Your pass to the rooms where culture happens.
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-gray-600 dark:text-gray-300">
            Frontrow is a full-stack event discovery, ticketing, and operations platform engineered for real-world concerts,
            conferences, workshops, and community gatherings. It connects attendees, event organizers, gate check-in staff,
            and platform administrators in one cohesive, security-hardened experience.
          </p>

          {/* 4 Role Cards */}
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {ROLE_CARDS.map((card) => {
              const RoleIcon = card.icon;
              return (
                <div
                  key={card.role}
                  className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-750 p-5 sm:p-6 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${card.accent}`}>
                        <RoleIcon size={20} />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{card.role}</p>
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{card.title}</h2>
                      </div>
                    </div>
                    <span className="rounded-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 px-2 py-0.5 text-[11px] font-mono text-gray-600 dark:text-gray-300 shrink-0">
                      {card.badge}
                    </span>
                  </div>
                  <p className="mt-3.5 text-sm leading-6 text-gray-600 dark:text-gray-300">{card.body}</p>
                </div>
              );
            })}
          </div>

          {/* Platform Highlights / Quick Links */}
          <div className="mt-10 pt-8 border-t border-gray-200 dark:border-gray-700">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
              Explore Frontrow
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {QUICK_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/80 hover:border-teal-400 dark:hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/30 p-4 transition-all"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-gray-900 dark:text-gray-100 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                      {item.label}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                  <ArrowRightIcon
                    size={16}
                    className="text-gray-400 dark:text-gray-500 group-hover:text-teal-600 dark:group-hover:text-teal-400 group-hover:translate-x-0.5 transition-all shrink-0"
                  />
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive FAQ Accordion Section */}
        <section
          id="faq"
          data-section="faq"
          ref={faqRef}
          className="scroll-mt-24 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs p-6 sm:p-8 md:p-12"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-gray-200 dark:border-gray-700 pb-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-600 dark:text-teal-400">
                Help &amp; Documentation
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
                Frequently Asked Questions
              </h2>
              <p className="mt-2 text-sm sm:text-base text-gray-600 dark:text-gray-300">
                Practical answers on ticketing, cancellations, organizer workflows, gate verification, and account security.
              </p>
            </div>
            <Link
              to="/privacy"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0"
            >
              <span>Read legal &amp; refund policies</span>
              <ArrowRightIcon size={14} />
            </Link>
          </div>

          <div className="mt-6 space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIndex === idx;
              const buttonId = `faq-trigger-${idx}`;
              const panelId = `faq-panel-${idx}`;

              return (
                <div
                  key={item.question}
                  className={`rounded-xl border transition-colors ${
                    isOpen
                      ? "border-teal-300 dark:border-teal-700 bg-teal-50/40 dark:bg-gray-750"
                      : "border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/70 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <h3>
                    <button
                      type="button"
                      id={buttonId}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-xl"
                    >
                      <span className="text-sm sm:text-base font-semibold text-gray-900 dark:text-gray-100">
                        <span className="mr-2.5 text-xs font-mono text-teal-600 dark:text-teal-400">
                          {String(idx + 1).padStart(2, "0")}.
                        </span>
                        {item.question}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 ${
                          isOpen
                            ? "bg-teal-600 text-white rotate-180"
                            : "bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600"
                        }`}
                        aria-hidden="true"
                      >
                        <ArrowDownIcon size={15} />
                      </span>
                    </button>
                  </h3>
                  {isOpen && (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      className="px-5 pb-5 pt-1 text-sm leading-6 text-gray-600 dark:text-gray-300"
                    >
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
