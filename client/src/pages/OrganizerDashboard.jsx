import { useState, useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
    CreateEventIcon,
    TotalEventsIcon,
    AttendeesIcon,
    MoneyIcon,
    ViewIcon,
    EditIcon,
    DeleteIcon,
    AnalyticsIcon,
    SettingsIcon,
    QrScanIcon,
    TimeIcon,
} from "../components/Icon";
import Tooltip from "../ui/Tooltip";
import { Checkbox, ConfirmDialog, DatePicker, Form, Input, Modal, Textarea } from "../ui";
import { fetchMyEvents, updateEvent, deleteEvent } from "../store/events/eventsSlice";
import { fetchOrganizerAttendees } from "../store/organizer/organizerAttendeesSlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";
import { usePreferences } from "../hooks/usePreferences";
import { buildEventDetailUrl } from "../utils/routeUtils";
import { formatMoney, convertCurrency } from "../utils/currency";
import { getOrganizerLockStatus } from "../utils/organizerLock";
import axios from "../api/axios";

function getEventConvertedRevenue(event, targetCurrency) {
    const rawRev = (event?.tickets || []).reduce(
        (sum, t) => sum + Number(t.price || 0) * Number(t.sold || 0),
        0
    );
    const fromCurr = event?.originalCurrency || event?.currency || "INR";
    const lockedRates =
        event?.currencyRateMode === "fixed" ? event?.lockedExchangeRates : null;
    const converted = convertCurrency(rawRev, fromCurr, targetCurrency, lockedRates);
    return converted !== null ? converted : rawRev;
}

export default function OrganizerDashboard() {
    usePageTitle("Organizer Dashboard");
    const dispatch = useDispatch();
    const { user } = useSelector((state) => state.auth);
    const { myEvents = [], loading } = useSelector((state) => state.events);
    const { attendees = [], stats: attendeeStats = {} } = useSelector(
        (state) => state.organizerAttendees || {}
    );

    const { formatDate, formatDateTime, currency, language } = usePreferences();
    const lockStatus = getOrganizerLockStatus(user);
    const canCreateEvents = !lockStatus.isLocked && hasPermission(user, "events_create");
    const canEditEvents = !lockStatus.isLocked && hasPermission(user, "events_edit");
    const canDeleteEvents = !lockStatus.isLocked && hasPermission(user, "events_delete");
    const canViewAttendees = !lockStatus.isLocked && hasPermission(user, ["bookings_status", "bookings_manage"]);
    const canViewAnalytics = !lockStatus.isLocked && hasPermission(user, "analytics_view");

    const [activities, setActivities] = useState([]);
    const [activityLoading, setActivityLoading] = useState(() => !lockStatus.isLocked);
    const [thirtyDaysCutoffMs] = useState(() => Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [actionFeedback, setActionFeedback] = useState("");
    const [actionError, setActionError] = useState("");

    // Inline Edit / Delete State for My Events
    const [editingEvent, setEditingEvent] = useState(null);
    const [editForm, setEditForm] = useState({
        title: "",
        description: "",
        date: "",
        startTime: "",
        capacity: "",
        allowWaitList: false,
    });
    const [savingEdit, setSavingEdit] = useState(false);
    const [eventToDelete, setEventToDelete] = useState(null);
    const [deletingEvent, setDeletingEvent] = useState(false);

    useEffect(() => {
        if (!lockStatus.isLocked && (canCreateEvents || hasPermission(user, ["events_edit", "events_delete", "events_manage"]))) {
            dispatch(fetchMyEvents());
        }
        if (canViewAttendees) {
            dispatch(fetchOrganizerAttendees());
        }
        let mounted = true;
        if (!lockStatus.isLocked) {
            axios
                .get("/users/organizer/activity")
                .then((res) => {
                    if (mounted && Array.isArray(res.data?.data?.activities)) {
                        setActivities(res.data.data.activities);
                    }
                })
                .catch(() => {})
                .finally(() => {
                    if (mounted) setActivityLoading(false);
                });
        }
        return () => {
            mounted = false;
        };
    }, [dispatch, user, canCreateEvents, canViewAttendees, lockStatus.isLocked]);

    const openEditEventModal = (ev) => {
        setActionError("");
        setEditingEvent(ev);
        setEditForm({
            title: ev.title || "",
            description: ev.description || "",
            date: ev.date ? String(ev.date).split("T")[0] : "",
            startTime: ev.startTime || "10:00",
            capacity: ev.capacity ?? "",
            allowWaitList: Boolean(ev.allowWaitList),
        });
    };

    const handleSaveInlineEdit = async (e) => {
        e?.preventDefault();
        if (!editingEvent) return;
        setActionError("");
        if (!editForm.title.trim()) {
            setActionError("Event title is required.");
            return;
        }
        setSavingEdit(true);
        try {
            await dispatch(
                updateEvent({
                    eventId: editingEvent._id,
                    updates: {
                        title: editForm.title.trim(),
                        description: editForm.description.trim(),
                        ...(editForm.date ? { date: editForm.date } : {}),
                        ...(editForm.startTime ? { startTime: editForm.startTime } : {}),
                        ...(editForm.capacity ? { capacity: Number(editForm.capacity) } : {}),
                        allowWaitList: Boolean(editForm.allowWaitList),
                    },
                })
            ).unwrap();
            setEditingEvent(null);
            dispatch(fetchMyEvents());
            setActionFeedback(`Updated "${editForm.title.trim()}" successfully.`);
            setTimeout(() => setActionFeedback(""), 4000);
        } catch (err) {
            setActionError(typeof err === "string" ? err : "Failed to update event");
        } finally {
            setSavingEdit(false);
        }
    };

    const handleConfirmDeleteEvent = async () => {
        if (!eventToDelete) return;
        setDeletingEvent(true);
        setActionError("");
        try {
            await dispatch(deleteEvent(eventToDelete._id)).unwrap();
            const deletedTitle = eventToDelete.title;
            setEventToDelete(null);
            dispatch(fetchMyEvents());
            setActionFeedback(`Deleted "${deletedTitle}".`);
            setTimeout(() => setActionFeedback(""), 4000);
        } catch (err) {
            setActionError(typeof err === "string" ? err : "Failed to delete event");
        } finally {
            setDeletingEvent(false);
        }
    };

    const stats = useMemo(() => {
        const totalEvents = myEvents.length;
        const approvedEvents = myEvents.filter((e) => e.approvalStatus === "approved").length;
        const pendingEvents = myEvents.filter((e) => e.approvalStatus === "pending").length;
        const rejectedEvents = myEvents.filter((e) => e.approvalStatus === "rejected").length;
        const hasServerAttendeeStats = typeof attendeeStats?.checkedIn === "number";
        const totalAttendees = hasServerAttendeeStats
            ? Number(attendeeStats.confirmed || 0)
            : attendees.filter((a) => a.status === "confirmed").length;
        const checkedInAttendees = hasServerAttendeeStats
            ? Number(attendeeStats.checkedIn || 0)
            : attendees.filter((a) => a.checkIn?.isCheckedIn).length;
        const cancelledAttendees = hasServerAttendeeStats
            ? Number(attendeeStats.cancelled || 0)
            : attendees.filter((a) => a.status === "cancelled").length;
        const totalRevenue = myEvents.reduce(
            (sum, e) => sum + getEventConvertedRevenue(e, currency),
            0
        );

        return {
            totalEvents,
            approvedEvents,
            pendingEvents,
            rejectedEvents,
            totalAttendees,
            checkedInAttendees,
            cancelledAttendees,
            totalRevenue,
        };
    }, [myEvents, attendees, attendeeStats, currency]);

    const chartEvents = useMemo(() => {
        const mapped = myEvents
            .map((e) => ({
                id: e._id,
                title: e.title || "Untitled",
                revenue: getEventConvertedRevenue(e, currency),
                bookingsCount: Number(e.bookingsCount || 0),
            }))
            .sort((a, b) => b.revenue - a.revenue);

        const topRows = mapped.slice(0, 6);
        const remaining = mapped.slice(6);
        const remainingRevenue = remaining.reduce((sum, r) => sum + r.revenue, 0);
        const remainingBookings = remaining.reduce((sum, r) => sum + r.bookingsCount, 0);
        const rows =
            remaining.length > 0 && remainingRevenue > 0
                ? [
                      ...topRows,
                      {
                          id: "other-active-events",
                          title: `Other Active Events (${remaining.length})`,
                          revenue: remainingRevenue,
                          bookingsCount: remainingBookings,
                      },
                  ]
                : topRows;

        const maxRevenue = Math.max(1, ...rows.map((r) => r.revenue));
        return { rows, maxRevenue };
    }, [myEvents, currency]);

    const derivedActivities = useMemo(() => {
        const safeActivities = Array.isArray(activities) ? activities : [];
        if (safeActivities.length > 0) return safeActivities.slice(0, 30);
        const cutoffMs = thirtyDaysCutoffMs;
        const fallback = [];
        (Array.isArray(myEvents) ? myEvents : []).slice(0, 15).forEach((e) => {
            const ts = e?.updatedAt || e?.createdAt || e?.date;
            const tsMs = ts ? new Date(ts).getTime() : NaN;
            if (Number.isFinite(tsMs) && tsMs < cutoffMs) return;
            const count = Number(e?.bookingsCount || 0);
            fallback.push({
                id: `ev_${e._id}`,
                type: e.approvalStatus === "approved" ? "event_approved" : "event_created",
                title: e.approvalStatus === "approved" ? "Event Published" : "Event Created",
                description: `"${e.title || "Untitled"}" (${count} ${count === 1 ? "attendee" : "attendees"})`,
                timestamp: ts,
            });
        });
        (Array.isArray(attendees) ? attendees : []).slice(0, 15).forEach((a) => {
            const ts = a?.updatedAt || a?.createdAt;
            const tsMs = ts ? new Date(ts).getTime() : NaN;
            if (Number.isFinite(tsMs) && tsMs < cutoffMs) return;
            fallback.push({
                id: `att_${a._id}`,
                type: a.status === "cancelled" ? "booking_cancelled" : "booking_received",
                title: a.status === "cancelled" ? "Booking Cancelled" : "Ticket Sold",
                description: `${a.event?.title || "Event"} • ${a.ticket?.name || "Standard"}`,
                timestamp: ts,
            });
        });
        return fallback
            .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
            .slice(0, 30);
    }, [activities, myEvents, attendees, thirtyDaysCutoffMs]);

    const donutSegments = useMemo(() => {
        const total = Math.max(1, stats.approvedEvents + stats.pendingEvents + stats.rejectedEvents);
        const approvedPct = Math.round((stats.approvedEvents / total) * 100);
        const pendingPct = Math.round((stats.pendingEvents / total) * 100);
        const rejectedPct = Math.max(0, 100 - approvedPct - pendingPct);
        return {
            approvedPct,
            pendingPct,
            rejectedPct,
            approvedDeg: Math.round((stats.approvedEvents / total) * 360),
            pendingDeg: Math.round((stats.pendingEvents / total) * 360),
        };
    }, [stats]);

    return (
        <main className="py-8 bg-gray-50 dark:bg-gray-900 min-h-screen transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                {/* ================= HEADER ================= */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                            Organizer Dashboard
                        </h1>
                        <p className="text-gray-600 dark:text-gray-400 mt-1">
                            Manage your events, monitor ticket sales, and track attendee growth
                        </p>
                    </div>

                    {canCreateEvents && (
                        <div className="flex items-center justify-end">
                            <Link to="/create-event">
                                <button
                                    type="button"
                                    className="flex items-center gap-2 bg-linear-to-r from-purple-600 to-pink-600 text-white px-5 py-2.5 rounded-lg shadow-md hover:shadow-lg transition font-medium cursor-pointer"
                                >
                                    <CreateEventIcon size={18} />
                                    Create Event
                                </button>
                            </Link>
                        </div>
                    )}
                </div>

                {/* ================= 10-DAY ORGANIZER PROFILE COMPLETION COUNTDOWN / LOCK ================= */}
                {lockStatus.applicable && (
                    <div
                        className={`mb-6 rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
                            lockStatus.isLocked
                                ? "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200"
                                : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
                        }`}
                    >
                        <div className="flex items-start gap-3">
                            <TimeIcon size={20} className="mt-0.5 shrink-0" />
                            <div>
                                <h2 className="text-sm font-bold">
                                    {lockStatus.isLocked
                                        ? "Guest-Only Access Active — 10-Day Completion Window Expired"
                                        : `Complete & Approve Organizer Profile — ${lockStatus.daysRemaining} Day${lockStatus.daysRemaining === 1 ? "" : "s"} Remaining`}
                                </h2>
                                <p className="text-xs mt-1 opacity-90">
                                    {lockStatus.isLocked
                                        ? "Your organizer tools are locked to guest-only permissions until your business details are completed and approved by an admin."
                                        : `Complete your organization details before ${lockStatus.deadlineAt ? formatDate(lockStatus.deadlineAt) : "the deadline"} and receive approval to avoid guest-only restriction.`}
                                </p>
                            </div>
                        </div>
                        <Link
                            to="/profile/section/organizer"
                            className={`px-4 py-2 rounded-lg text-xs font-semibold text-white shrink-0 text-center transition ${
                                lockStatus.isLocked ? "bg-red-600 hover:bg-red-700" : "bg-amber-600 hover:bg-amber-700"
                            }`}
                        >
                            {lockStatus.isCompleted ? "Review Submission" : "Complete Profile Now"}
                        </Link>
                    </div>
                )}

                {actionFeedback && (
                    <div className="mb-6 p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-sm font-medium">
                        {actionFeedback}
                    </div>
                )}
                {actionError && (
                    <div className="mb-6 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 text-sm font-medium">
                        {actionError}
                    </div>
                )}

                {/* ================= STATS ================= */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex items-center">
                        <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/40 rounded-lg flex items-center justify-center mr-4 text-blue-600 dark:text-blue-300">
                            <TotalEventsIcon size={24} />
                        </div>
                        <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Total Events</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.totalEvents}</p>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex items-center">
                        <div className="w-12 h-12 bg-green-100 dark:bg-green-900/40 rounded-lg flex items-center justify-center mr-4 text-green-600 dark:text-green-300">
                            <AttendeesIcon size={24} />
                        </div>
                        <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Total Attendees</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.totalAttendees}</p>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex items-center">
                        <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900/40 rounded-lg flex items-center justify-center mr-4 text-purple-600 dark:text-purple-300">
                            <MoneyIcon size={24} />
                        </div>
                        <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Total Revenue</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                                {formatMoney({ amount: stats.totalRevenue, fromCurrency: currency, toCurrency: currency, locale: language, allowZero: true })}
                            </p>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex items-center">
                        <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-900/40 rounded-lg flex items-center justify-center mr-4 text-emerald-600 dark:text-emerald-300">
                            <ViewIcon size={24} />
                        </div>
                        <div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Approved Events</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.approvedEvents}</p>
                        </div>
                    </div>
                </div>

                {/* ================= MAIN CONTENT ================= */}
                <div className="space-y-8">
                    {/* Row 1: Quick Actions & Organizer Profile */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
                        <div className="lg:col-span-2 flex flex-col">
                            {/* Quick Actions */}
                            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex flex-col justify-between h-full">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
                                        Quick Actions
                                    </h2>

                                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                                        {canCreateEvents && (
                                            <Link
                                                to="/create-event"
                                                className="flex flex-col items-center p-4 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/40 rounded-xl transition text-purple-700 dark:text-purple-300"
                                            >
                                                <CreateEventIcon size={24} className="mb-2" />
                                                <span className="text-sm font-medium">Create Event</span>
                                            </Link>
                                        )}

                                        {canViewAttendees && (
                                            <Link
                                                to="/attendees"
                                                className="flex flex-col items-center p-4 bg-green-50 dark:bg-green-950/40 hover:bg-green-100 dark:hover:bg-green-900/40 rounded-xl transition text-green-700 dark:text-green-300"
                                            >
                                                <AttendeesIcon size={24} className="mb-2" />
                                                <span className="text-sm font-medium">Attendees</span>
                                            </Link>
                                        )}

                                        {canViewAttendees && (
                                            <Link
                                                to="/verify-ticket"
                                                className="flex flex-col items-center p-4 bg-pink-50 dark:bg-pink-950/40 hover:bg-pink-100 dark:hover:bg-pink-900/40 rounded-xl transition text-pink-700 dark:text-pink-300"
                                            >
                                                <QrScanIcon size={24} className="mb-2" />
                                                <span className="text-sm font-medium">Verify Tickets</span>
                                            </Link>
                                        )}

                                        {canViewAnalytics && (
                                            <Link
                                                to="/analytics"
                                                className="flex flex-col items-center p-4 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-xl transition text-blue-700 dark:text-blue-300"
                                            >
                                                <AnalyticsIcon size={24} className="mb-2" />
                                                <span className="text-sm font-medium">Analytics</span>
                                            </Link>
                                        )}

                                        <Link
                                            to="/settings"
                                            className="flex flex-col items-center p-4 bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition text-gray-700 dark:text-gray-300"
                                        >
                                            <SettingsIcon size={24} className="mb-2" />
                                            <span className="text-sm font-medium">Settings</span>
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="lg:col-span-1 flex flex-col">
                            {/* Organizer Profile Card */}
                            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex flex-col justify-between h-full">
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
                                        Organizer Profile
                                    </h3>
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-12 h-12 rounded-full bg-linear-to-r from-purple-600 to-pink-600 flex items-center justify-center font-bold text-white text-lg">
                                            {user?.profile?.firstName?.charAt(0) || "O"}
                                        </div>
                                        <div>
                                            <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                {user?.profile?.firstName} {user?.profile?.lastName}
                                            </p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">{user?.email}</p>
                                        </div>
                                    </div>
                                    <div className="text-xs text-gray-600 dark:text-gray-400 space-y-1">
                                        <p>Business: <span className="font-medium text-gray-900 dark:text-gray-100">{user?.organizerProfile?.businessInfo?.businessName || "Verified Organizer"}</span></p>
                                        <p>Status: <span className="font-medium text-green-600 dark:text-green-400 capitalize">{user?.organizerProfile?.status || "Active"}</span></p>
                                    </div>
                                </div>
                                <div className="mt-4 pt-2">
                                    <Link
                                        to="/settings"
                                        className="block text-center py-2 px-4 border border-gray-300 dark:border-gray-600 rounded-lg text-xs font-medium text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition"
                                    >
                                        Manage Organization Settings
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Row 1.5: Charts & Performance Analytics */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                        {/* Revenue by Event Bar Chart */}
                        <div className="lg:col-span-7 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex flex-col justify-between">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        Event Revenue Breakdown
                                    </h2>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Converted gross ticket revenue across active events ({currency})
                                    </p>
                                </div>
                                {canViewAnalytics && (
                                    <Link
                                        to="/analytics"
                                        className="text-xs font-medium text-purple-600 dark:text-purple-400 hover:underline"
                                    >
                                        Full Analytics →
                                    </Link>
                                )}
                            </div>

                            {chartEvents.rows.length === 0 ? (
                                <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                                    Create events and receive bookings to see revenue trends here.
                                </div>
                            ) : (
                                <div className="space-y-3 pt-2">
                                    {chartEvents.rows.map((row) => {
                                        const widthPct = Math.max(6, Math.round((row.revenue / chartEvents.maxRevenue) * 100));
                                        return (
                                            <div key={row.id} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-medium text-gray-800 dark:text-gray-200 truncate max-w-[60%]">
                                                        {row.title}
                                                    </span>
                                                    <span className="font-semibold text-gray-700 dark:text-gray-300">
                                                        {formatMoney({ amount: row.revenue, fromCurrency: currency, toCurrency: currency, locale: language, allowZero: true })} • {row.bookingsCount} sold
                                                    </span>
                                                </div>
                                                <div className="w-full h-2.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-linear-to-r from-purple-600 to-pink-500 rounded-full transition-all duration-300"
                                                        style={{ width: `${row.revenue > 0 ? widthPct : 4}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Approval & Check-In Mix Donut + Progress */}
                        <div className="lg:col-span-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-xs flex flex-col justify-between">
                            <div>
                                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                    Events &amp; Attendance Mix
                                </h2>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-5">
                                    Distribution across event approvals and gate check-ins
                                </p>

                                <div className="flex items-center gap-6">
                                    <div
                                        className="w-24 h-24 rounded-full shrink-0 flex items-center justify-center relative"
                                        style={{
                                            background: `conic-gradient(#10b981 0deg ${donutSegments.approvedDeg}deg, #f59e0b ${donutSegments.approvedDeg}deg ${donutSegments.approvedDeg + donutSegments.pendingDeg}deg, #ef4444 ${donutSegments.approvedDeg + donutSegments.pendingDeg}deg 360deg)`,
                                        }}
                                    >
                                        <div className="w-14 h-14 rounded-full bg-white dark:bg-gray-800 flex flex-col items-center justify-center">
                                            <span className="text-sm font-bold text-gray-900 dark:text-gray-100">{stats.totalEvents}</span>
                                            <span className="text-[10px] text-gray-500 dark:text-gray-400">Events</span>
                                        </div>
                                    </div>
                                    <div className="space-y-1.5 text-xs flex-1">
                                        <div className="flex justify-between">
                                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">● Approved</span>
                                            <span className="font-semibold text-gray-900 dark:text-gray-100">{stats.approvedEvents} ({donutSegments.approvedPct}%)</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-amber-600 dark:text-amber-400 font-medium">● Pending</span>
                                            <span className="font-semibold text-gray-900 dark:text-gray-100">{stats.pendingEvents} ({donutSegments.pendingPct}%)</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-red-600 dark:text-red-400 font-medium">● Rejected</span>
                                            <span className="font-semibold text-gray-900 dark:text-gray-100">{stats.rejectedEvents} ({donutSegments.rejectedPct}%)</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-700 grid grid-cols-3 gap-2 text-center text-xs">
                                <div className="p-2 rounded-lg bg-gray-50 dark:bg-gray-700/40">
                                    <p className="text-gray-500 dark:text-gray-400">Confirmed</p>
                                    <p className="font-bold text-gray-900 dark:text-gray-100">{stats.totalAttendees}</p>
                                </div>
                                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
                                    <p className="text-emerald-700 dark:text-emerald-400">Checked In</p>
                                    <p className="font-bold text-emerald-700 dark:text-emerald-300">{stats.checkedInAttendees}</p>
                                </div>
                                <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/30">
                                    <p className="text-red-600 dark:text-red-400">Cancelled</p>
                                    <p className="font-bold text-red-700 dark:text-red-300">{stats.cancelledAttendees}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Row 2: My Events (Full Width, Compact) */}
                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden">
                        <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                    My Events
                                </h2>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    {myEvents.length} {myEvents.length === 1 ? "active event" : "active events"}
                                </p>
                            </div>
                            {canCreateEvents && (
                                <Link
                                    to="/create-event"
                                    className="text-sm text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-medium"
                                >
                                    + New Event
                                </Link>
                            )}
                        </div>

                        {loading ? (
                            <p className="p-8 text-center text-gray-500 dark:text-gray-400">Loading events...</p>
                        ) : myEvents.length === 0 ? (
                            <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                                You have not created any events yet.
                                <div className="mt-3">
                                    <Link
                                        to="/create-event"
                                        className="text-sm text-purple-600 dark:text-purple-400 font-medium hover:underline"
                                    >
                                        Create your first event →
                                    </Link>
                                </div>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                {myEvents.map((e) => {
                                    const eventRevenue = getEventConvertedRevenue(e, currency);
                                    const attendeeCount = Number(e.bookingsCount || 0);

                                    return (
                                        <div
                                            key={e._id}
                                            className="p-5 hover:bg-gray-50 dark:hover:bg-gray-700/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition"
                                        >
                                            <div className="min-w-0">
                                                <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-base truncate">
                                                    {e.title}
                                                </h3>
                                                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-gray-500 dark:text-gray-400">
                                                    <span>{formatDate(e.date)}</span>
                                                    <span>•</span>
                                                    <span>
                                                        {attendeeCount} {attendeeCount === 1 ? "attendee" : "attendees"}
                                                    </span>
                                                    <span>•</span>
                                                    <span className="font-medium text-green-600 dark:text-green-400">
                                                        {formatMoney({
                                                            amount: eventRevenue,
                                                            fromCurrency: currency,
                                                            toCurrency: currency,
                                                            locale: language,
                                                            allowZero: true,
                                                        })}
                                                    </span>
                                                    <span>•</span>
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full capitalize font-medium ${
                                                            e.approvalStatus === "approved"
                                                                ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                                                                : e.approvalStatus === "rejected"
                                                                ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                                                                : "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400"
                                                        }`}
                                                    >
                                                        {e.approvalStatus}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                <Link
                                                    to={buildEventDetailUrl(e)}
                                                    className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-1"
                                                >
                                                    <ViewIcon size={14} />
                                                    View
                                                </Link>

                                                {canEditEvents && (
                                                    e.approvalStatus === "approved" ? (
                                                        <Tooltip
                                                            content="Live approved events are locked from inline editing to protect existing bookings"
                                                            variant="default"
                                                            placement="top"
                                                        >
                                                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 select-none">
                                                                <svg
                                                                    className="w-3.5 h-3.5 shrink-0"
                                                                    viewBox="0 0 24 24"
                                                                    fill="none"
                                                                    stroke="currentColor"
                                                                    strokeWidth="2"
                                                                    strokeLinecap="round"
                                                                    strokeLinejoin="round"
                                                                    aria-hidden="true"
                                                                >
                                                                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                                                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                                                </svg>
                                                                Approved • Locked
                                                            </span>
                                                        </Tooltip>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditEventModal(e)}
                                                            className="px-3 py-1.5 border border-purple-200 dark:border-purple-700 text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <EditIcon size={14} />
                                                            Edit
                                                        </button>
                                                    )
                                                )}

                                                {canDeleteEvents && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setEventToDelete(e)}
                                                        className="px-3 py-1.5 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <DeleteIcon size={14} />
                                                        Delete
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Row 3: Balanced Recent Attendees & Recent Activity */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                        {/* Recent Attendees */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                    Recent Attendees
                                </h2>
                                <Link to="/attendees" className="text-sm text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-medium">
                                    View All
                                </Link>
                            </div>

                            <div>
                                {attendees.length === 0 ? (
                                    <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                                        No ticket sales yet.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                        {attendees.slice(0, 5).map((a) => (
                                            <div key={a._id} className="p-5 hover:bg-gray-50 dark:hover:bg-gray-700/40 flex items-center justify-between transition">
                                                <div>
                                                    <p className="font-semibold text-gray-900 dark:text-gray-100 text-sm">
                                                        {a.user?.profile?.firstName || a.attendee?.first_name || "Guest"}{" "}
                                                        {a.user?.profile?.lastName || a.attendee?.last_name || ""}
                                                    </p>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{a.event?.title || "Event Attendee"}</p>
                                                </div>
                                                <span className="font-bold text-gray-900 dark:text-gray-100 text-sm">
                                                    {formatMoney({
                                                        amount: a.amountPaid || 0,
                                                        fromCurrency: a.currency || a.event?.originalCurrency || a.event?.currency || "INR",
                                                        toCurrency: currency,
                                                        locale: language,
                                                        allowZero: true,
                                                    })}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Recent Activities Feed */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        Recent Activity
                                    </h2>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                        Remembered for the last 30 days (up to 30 recent items)
                                    </p>
                                </div>
                                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60">
                                    Last 30 days • Max 30
                                </span>
                            </div>
                            <div className="divide-y divide-gray-100 dark:divide-gray-700/60 max-h-96 overflow-y-auto">
                                {activityLoading ? (
                                    <p className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                                        Loading activity...
                                    </p>
                                ) : derivedActivities.length === 0 ? (
                                    <p className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                                        No organizer activity recorded in the last 30 days (up to 30 recent items are shown here).
                                    </p>
                                ) : (
                                    derivedActivities.map((act, idx) => (
                                        <div key={act?.id || `org-act-${idx}`} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition">
                                            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                {act?.title || "Activity"}
                                            </p>
                                            {act?.description && (
                                                <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                                                    {act.description}
                                                </p>
                                            )}
                                            {act?.timestamp && (
                                                <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
                                                    {formatDateTime(act.timestamp)}
                                                </p>
                                            )}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Inline Event Edit Modal */}
            <Modal
                isOpen={!!editingEvent}
                onClose={() => {
                    if (!savingEdit) {
                        setEditingEvent(null);
                        setActionError("");
                    }
                }}
                title="Edit Event Details"
                subtitle="Update your pending or draft event details inline."
                maxWidth="max-w-lg"
                loading={savingEdit}
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full">
                        <button
                            type="button"
                            onClick={() => setEditingEvent(null)}
                            disabled={savingEdit}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="inline-edit-event-form"
                            disabled={savingEdit}
                            className="px-5 py-2 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                        >
                            {savingEdit ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                }
            >
                <Form id="inline-edit-event-form" onSubmit={handleSaveInlineEdit} className="space-y-4">
                    <Input
                        label="Event Title *"
                        required
                        value={editForm.title}
                        onChange={(val) => setEditForm((p) => ({ ...p, title: val }))}
                    />
                    <Textarea
                        label="Description"
                        rows={3}
                        value={editForm.description}
                        onChange={(val) => setEditForm((p) => ({ ...p, description: val }))}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <DatePicker
                            label="Event Date"
                            value={editForm.date}
                            onChange={(val) => setEditForm((p) => ({ ...p, date: val }))}
                        />
                        <Input
                            label="Total Capacity"
                            type="number"
                            min={1}
                            value={editForm.capacity}
                            onChange={(val) => setEditForm((p) => ({ ...p, capacity: val }))}
                        />
                    </div>
                    <Checkbox
                        label="Allow Waitlist when tickets sell out"
                        checked={editForm.allowWaitList}
                        onChange={(checked) => setEditForm((p) => ({ ...p, allowWaitList: checked }))}
                    />
                </Form>
            </Modal>

            {/* Inline Delete Confirmation */}
            <ConfirmDialog
                isOpen={!!eventToDelete}
                onClose={() => setEventToDelete(null)}
                onConfirm={handleConfirmDeleteEvent}
                title="Delete Event?"
                message={`Delete "${eventToDelete?.title || ""}"? This hides the event from public listings and organizer tables.`}
                variant="danger"
                confirmText="Delete Event"
                cancelText="Cancel"
                loading={deletingEvent}
            />
        </main>
    );
}