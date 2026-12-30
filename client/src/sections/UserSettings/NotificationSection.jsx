import { useState } from "react";
import Toggle from "../../ui/Toggle";
import SaveButton from "../../ui/SaveButton";
import { MailIcon, NotificationIcon, SmartphoneIcon, GlobeIcon } from "../../components/Icon";

/**
 * NotificationSection
 *
 * Source: user.settings.notifications
 * Supports overall master toggle + channel & type-specific preferences
 * including Browser / Web Push notifications.
 */
export default function NotificationSection({
    notifications = {},
    onChange,
    onSave,
    saving = false,
}) {
    const isOverall = notifications.overall !== false;
    const inApp = notifications.inApp || {};
    const email = notifications.email || {};
    const sms = notifications.sms || {};
    const push = notifications.push || {};

    const isPushSupported = typeof window !== "undefined" && "Notification" in window;
    const [browserPermission, setBrowserPermission] = useState(() =>
        isPushSupported ? window.Notification.permission : "unsupported"
    );
    const [pushStatusNote, setPushStatusNote] = useState("");

    const updateMaster = (val) => {
        onChange?.({
            ...notifications,
            overall: val,
        });
    };

    const updateChannelSetting = (channel, field, val) => {
        onChange?.({
            ...notifications,
            [channel]: {
                ...(notifications[channel] || {}),
                [field]: val,
            },
        });
    };

    const handleWebPushToggle = async (enabled) => {
        setPushStatusNote("");
        if (!enabled) {
            onChange?.({
                ...notifications,
                push: {
                    ...push,
                    bookingConfirmation: false,
                    eventUpdates: false,
                    reminders: false,
                    permission: browserPermission,
                },
            });
            return;
        }

        if (!isPushSupported) {
            setBrowserPermission("unsupported");
            setPushStatusNote("Web Push notifications are not supported by this browser.");
            return;
        }

        let nextPerm = window.Notification.permission;
        if (nextPerm === "default" && typeof window.Notification.requestPermission === "function") {
            try {
                nextPerm = await window.Notification.requestPermission();
            } catch {
                nextPerm = window.Notification.permission;
            }
        }
        setBrowserPermission(nextPerm);

        if (nextPerm === "denied") {
            setPushStatusNote(
                "Browser permission is blocked. Enable notifications for this site in your browser address bar settings."
            );
            onChange?.({
                ...notifications,
                push: {
                    ...push,
                    bookingConfirmation: false,
                    eventUpdates: false,
                    reminders: false,
                    permission: "denied",
                },
            });
            return;
        }

        onChange?.({
            ...notifications,
            push: {
                ...push,
                bookingConfirmation: true,
                eventUpdates: true,
                reminders: true,
                permission: nextPerm,
            },
        });
    };

    const isWebPushEnabled =
        browserPermission !== "denied" &&
        Boolean(push.bookingConfirmation || push.eventUpdates || push.reminders);

    return (
        <section className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 space-y-8">
            {/* Header */}
            <div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                    Notification Preferences
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Control how and when you receive event reminders, booking updates, and announcements.
                </p>
            </div>

            {/* Master Toggle */}
            <div className="p-4 bg-purple-50 dark:bg-purple-950/40 rounded-xl border border-purple-100 dark:border-purple-800 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-purple-900 dark:text-purple-200">Allow Notifications</h3>
                    <p className="text-xs text-purple-700 dark:text-purple-300">Master switch for all platform communications.</p>
                </div>
                <Toggle
                    checked={isOverall}
                    onChange={updateMaster}
                    ariaLabel="Allow Notifications"
                />
            </div>

            {/* Channel Preferences */}
            <div className={`space-y-6 ${!isOverall ? "opacity-50" : ""}`}>
                {/* Email Notifications */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <MailIcon size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
                        <span>Email Notifications</span>
                    </h3>
                    <div className="space-y-3 pl-2">
                        <Toggle
                            label="Booking Confirmations & Invoices"
                            description="Receive PDF tickets and confirmation receipts immediately upon booking."
                            checked={email.bookingConfirmation !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("email", "bookingConfirmation", v)}
                        />
                        <Toggle
                            label="Event Schedule & Venue Updates"
                            description="Get notified if an event time, speaker, or location changes."
                            checked={email.eventUpdates !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("email", "eventUpdates", v)}
                        />
                        <Toggle
                            label="Event Reminders"
                            description="Helpful reminders sent 24 hours and 2 hours before your event begins."
                            checked={email.reminders !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("email", "reminders", v)}
                        />
                        <Toggle
                            label="Promotions & Marketing Updates"
                            description="Curated recommendations for trending events and early bird offers."
                            checked={Boolean(email.marketing)}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("email", "marketing", v)}
                        />
                    </div>
                </div>

                {/* In-App Notifications */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <NotificationIcon size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
                        <span>In-App Notifications</span>
                    </h3>
                    <div className="space-y-3 pl-2">
                        <Toggle
                            label="Booking Status Updates"
                            description="Real-time alerts in the application header notification center."
                            checked={inApp.bookingConfirmation !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("inApp", "bookingConfirmation", v)}
                        />
                        <Toggle
                            label="Organizer Announcements"
                            description="Live broadcast messages from organizers regarding registered events."
                            checked={inApp.eventUpdates !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("inApp", "eventUpdates", v)}
                        />
                        <Toggle
                            label="Reminders & Start Calls"
                            description="Real-time alerts when virtual event streams or physical doors open."
                            checked={inApp.reminders !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("inApp", "reminders", v)}
                        />
                    </div>
                </div>

                {/* SMS Notifications */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <SmartphoneIcon size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
                        <span>SMS Notifications</span>
                    </h3>
                    <div className="space-y-3 pl-2">
                        <Toggle
                            label="Ticket Verification SMS"
                            description="Entry pass and emergency SMS notifications."
                            checked={sms.bookingConfirmation !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("sms", "bookingConfirmation", v)}
                        />
                        <Toggle
                            label="Critical Alerts"
                            description="Immediate SMS alerts for sudden cancellations or venue emergencies."
                            checked={sms.reminders !== false}
                            disabled={!isOverall}
                            onChange={(v) => updateChannelSetting("sms", "reminders", v)}
                        />
                    </div>
                </div>

                {/* Browser / Web Push Notifications */}
                <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                            <GlobeIcon size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
                            <span>Browser / Web Push Notifications</span>
                        </h3>
                        <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                                browserPermission === "granted"
                                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                    : browserPermission === "denied"
                                    ? "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                                    : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600"
                            }`}
                        >
                            {browserPermission === "granted"
                                ? "Browser Permission Granted"
                                : browserPermission === "denied"
                                ? "Permission Blocked"
                                : browserPermission === "unsupported"
                                ? "Browser Unsupported"
                                : "Permission Not Granted"}
                        </span>
                    </div>

                    <div className="space-y-3 pl-2">
                        <Toggle
                            label="Enable Browser Push Alerts"
                            description="Receive desktop/mobile browser alerts even when the tab is in the background."
                            checked={isWebPushEnabled}
                            disabled={!isOverall}
                            onChange={handleWebPushToggle}
                        />

                        {isWebPushEnabled && (
                            <div className="space-y-3 pt-2 border-t border-gray-100 dark:border-gray-700/70">
                                <Toggle
                                    label="Push Booking Confirmations"
                                    description="Instant desktop notification when a booking is confirmed."
                                    checked={Boolean(push.bookingConfirmation)}
                                    disabled={!isOverall}
                                    onChange={(v) => updateChannelSetting("push", "bookingConfirmation", v)}
                                />
                                <Toggle
                                    label="Push Event Updates"
                                    description="Instant alert when schedule, venue, or ticket updates happen."
                                    checked={Boolean(push.eventUpdates)}
                                    disabled={!isOverall}
                                    onChange={(v) => updateChannelSetting("push", "eventUpdates", v)}
                                />
                                <Toggle
                                    label="Push Event Start Reminders"
                                    description="Quick reminder 30 minutes before check-in opens."
                                    checked={Boolean(push.reminders)}
                                    disabled={!isOverall}
                                    onChange={(v) => updateChannelSetting("push", "reminders", v)}
                                />
                            </div>
                        )}

                        {pushStatusNote && (
                            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                                {pushStatusNote}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Save Action */}
            <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
                <SaveButton onClick={onSave} loading={saving}>
                    Save Notification Settings
                </SaveButton>
            </div>
        </section>
    );
}