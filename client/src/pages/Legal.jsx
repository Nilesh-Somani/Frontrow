import { useLocation, Link } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";

export default function Legal() {
    const location = useLocation();
    const path = location.pathname;

    const activeTab = path.includes("refund")
        ? "refund"
        : path.includes("terms")
        ? "terms"
        : "privacy";

    const pageTitle = activeTab === "refund" ? "Refund Policy" : activeTab === "terms" ? "Terms of Service" : "Privacy Policy";
    usePageTitle(pageTitle);

    return (
        <main className="py-12 bg-gray-50 dark:bg-gray-900 flex-1">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* Header */}
                <div className="text-center mb-10">
                    <h1 className="text-3xl font-extrabold text-gray-900 dark:text-gray-100 tracking-tight sm:text-4xl">
                        Legal Information &amp; Policies
                    </h1>
                    <p className="mt-2 text-base text-gray-600 dark:text-gray-400">
                        Transparency, privacy, and fair terms for all Frontrow attendees, organizers, and gate staff.
                    </p>
                </div>

                {/* Responsive Tabs */}
                <div
                    role="tablist"
                    aria-label="Legal policy sections"
                    className="flex flex-wrap sm:flex-nowrap gap-1 border-b border-gray-200 dark:border-gray-700 mb-8 bg-white dark:bg-gray-800 rounded-t-xl p-2 shadow-xs"
                >
                    <Link
                        to="/privacy"
                        role="tab"
                        aria-selected={activeTab === "privacy"}
                        className={`flex-1 min-w-[120px] text-center py-3 px-3 text-sm font-medium rounded-lg transition-colors ${
                            activeTab === "privacy"
                                ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    >
                        Privacy Policy
                    </Link>
                    <Link
                        to="/terms"
                        role="tab"
                        aria-selected={activeTab === "terms"}
                        className={`flex-1 min-w-[120px] text-center py-3 px-3 text-sm font-medium rounded-lg transition-colors ${
                            activeTab === "terms"
                                ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    >
                        Terms of Service
                    </Link>
                    <Link
                        to="/refund"
                        role="tab"
                        aria-selected={activeTab === "refund"}
                        className={`flex-1 min-w-[120px] text-center py-3 px-3 text-sm font-medium rounded-lg transition-colors ${
                            activeTab === "refund"
                                ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-750"
                        }`}
                    >
                        Refund Policy
                    </Link>
                </div>

                {/* Content */}
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xs border border-gray-200 dark:border-gray-700 p-6 sm:p-10 space-y-6 text-gray-700 dark:text-gray-300 leading-relaxed text-sm">
                    {activeTab === "privacy" && (
                        <div className="space-y-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700 pb-3">
                                Privacy Policy
                            </h2>
                            <p>
                                Last updated: <strong>December 2026</strong>
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                1. Information We Collect
                            </h3>
                            <p>
                                We collect information you provide directly when creating an account, applying as an organizer,
                                booking tickets, or contacting support. This includes your name, username, email address, phone
                                number, saved billing addresses, booking records, and event feedback or reviews.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                2. Granular Profile Visibility &amp; Communication Preferences
                            </h3>
                            <p>
                                Frontrow provides fine-grained privacy controls in your Profile and Settings. You decide whether
                                your profile is public or private, whether your email address and phone number are visible to
                                other members or event organizers, and whether you receive transactional updates or optional
                                email and newsletter communications.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                3. Authentication Credentials &amp; Session Management
                            </h3>
                            <p>
                                Passwords are protected with bcrypt hashing. When you enable optional security factors, we store
                                WebAuthn Passkey public-key credentials, encrypted TOTP 2FA secrets, or Google OAuth identifiers
                                solely to verify your identity. Authenticated sessions rely on secure HTTP-only cookies, and you
                                can inspect active devices and revoke sessions at any time from Settings.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                4. Media Uploads &amp; Payment Tokenization
                            </h3>
                            <p>
                                Uploaded profile avatars and event banners are stored and delivered via Cloudinary CDN. Paid
                                checkouts are processed through Razorpay and Stripe using tokenized orders and sessions—Frontrow
                                never stores raw payment card numbers or CVV codes, and we never sell your personal data to third
                                parties.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                5. Privacy Inquiries
                            </h3>
                            <p>
                                Questions regarding data access, correction, or deletion can be directed to{" "}
                                <a href="mailto:support@frontrow.events" className="text-teal-600 dark:text-teal-400 hover:underline font-medium">
                                    support@frontrow.events
                                </a>
                                .
                            </p>
                        </div>
                    )}

                    {activeTab === "terms" && (
                        <div className="space-y-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700 pb-3">
                                Terms of Service
                            </h2>
                            <p>
                                Last updated: <strong>December 2026</strong>
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                1. Acceptance of Terms
                            </h3>
                            <p>
                                By accessing or using Frontrow, you agree to comply with these Terms of Service and all applicable
                                laws. If you do not agree, please discontinue use of the platform.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                2. Attendee &amp; Organizer Responsibilities
                            </h3>
                            <p>
                                Attendees must provide accurate booking information and respect event entry rules and private
                                invitation boundaries. Organizers are solely responsible for truthful event descriptions, venue
                                details, schedules, ticket pricing, compliance with local regulations, and timely attendee
                                communication.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                3. Event Moderation &amp; 10-Day Organizer Profile Grace/Lock Policy
                            </h3>
                            <p>
                                Frontrow administrators review organizer applications and moderate event listings to maintain
                                platform trust. Approved or pending organizer accounts with incomplete required profile details
                                are granted a 10-day completion grace period; if the organizer profile remains incomplete or
                                unapproved after 10 days, the account is automatically restricted to guest-only access until the
                                required profile information is completed and approved.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                4. Gate Scanner Staff Usage
                            </h3>
                            <p>
                                Organizers may provision temporary event-scoped or permanent Gate Scanner Staff credentials
                                strictly for verifying attendee QR passes at event check-in. Organizers are responsible for
                                managing scanner passcodes, gate assignments, and prompt revocation when staff access is no
                                longer required.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                5. Prohibited Security Abuse
                            </h3>
                            <p>
                                Users must not post fraudulent listings, forge or tamper with encrypted QR tickets, scrape
                                protected data, attempt prototype-pollution or automated probe attacks, bypass rate limits, or
                                seek unauthorized access to administrative, organizer, or peer accounts.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                6. Account Suspension &amp; Recovery Appeals
                            </h3>
                            <p>
                                Accounts violating these Terms may be suspended by platform administrators. Frontrow displays the
                                specific suspension reason directly to the affected user and provides a self-service recovery
                                appeal workflow so you can submit context and request an administrative review to restore
                                access.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                7. Legal Contact
                            </h3>
                            <p>
                                For terms or moderation inquiries, contact{" "}
                                <a href="mailto:support@frontrow.events" className="text-teal-600 dark:text-teal-400 hover:underline font-medium">
                                    support@frontrow.events
                                </a>
                                .
                            </p>
                        </div>
                    )}

                    {activeTab === "refund" && (
                        <div className="space-y-6">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700 pb-3">
                                Refund &amp; Cancellation Policy
                            </h2>
                            <p>
                                Last updated: <strong>December 2026</strong>
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                1. Organizer-Cancelled Events
                            </h3>
                            <p>
                                If an event is cancelled by the organizer or removed due to administrative action, affected
                                attendees receive a full 100% refund back to their original Razorpay or Stripe payment method,
                                typically settling within 5–7 business days depending on your bank or card issuer.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                2. Attendee Self-Service Cancellations
                            </h3>
                            <p>
                                Attendees can cancel eligible bookings directly from the My Bookings page. Upon confirmation,
                                Frontrow atomically restores the released seats back into the event&apos;s available inventory and
                                initiates the Razorpay or Stripe refund workflow (subject to the event&apos;s cancellation cutoff
                                window). Free-ticket bookings cancel immediately and release seats back to the pool or waitlist.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                3. Rescheduled Editions &amp; Waitlists
                            </h3>
                            <p>
                                When an event edition is rescheduled, existing ticket holders are notified via email and
                                real-time in-app alerts; attendees unable to attend the new date may request a cancellation
                                review through support. Joining a waitlist carries no charge unless you complete a subsequent
                                ticket booking when seats open.
                            </p>

                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                4. Disputes &amp; Support
                            </h3>
                            <p>
                                For disputes regarding payments, partial settlements, or delayed refunds, please reach out with
                                your booking reference to{" "}
                                <a href="mailto:support@frontrow.events" className="text-teal-600 dark:text-teal-400 hover:underline font-medium">
                                    support@frontrow.events
                                </a>
                                .
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}
