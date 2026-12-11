import { useState, useEffect, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
    TotalEventsIcon,
    AttendeesIcon,
    UsersIcon,
    PendingIcon,
    ConfirmedIcon,
    MoneyIcon,
    CategoriesIcon,
} from "../components/Icon";
import AdminShell from "../layouts/AdminShell";
import AdminCategoriesModal from "../components/admin/AdminCategoriesModal";
import { fetchAllEvents } from "../store/admin/adminEventsSlice";
import { fetchAllUsers } from "../store/admin/adminUsersSlice";
import { fetchOrganizerApplications } from "../store/admin/organizerApplicationsSlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";
import { usePreferences } from "../hooks/usePreferences";
import { formatMoney, convertCurrency } from "../utils/currency";
import axios from "../api/axios";

export default function AdminDashboard() {
    usePageTitle("Admin Dashboard");
    const dispatch = useDispatch();
    const currentUser = useSelector((state) => state.auth.user);
    const { events = [] } = useSelector((state) => state.adminEvents || {});
    const { users = [] } = useSelector((state) => state.adminUsers || {});
    const { applications = [] } = useSelector((state) => state.organizerApplications || {});

    const { formatDate, formatDateTime, currency, language } = usePreferences();
    const canViewEvents = hasPermission(currentUser, ["events_manage", "events_approve"]);
    const canViewUsers = hasPermission(currentUser, ["users_view", "users_manage"]);
    const canViewApplications = hasPermission(currentUser, ["organizers_manage", "organizers_approve"]);
    const canViewAnalytics = hasPermission(currentUser, "analytics_view");
    const canManageCategories = hasPermission(currentUser, "categories_manage");
    const canViewErrors = hasPermission(currentUser, "error_logs_view");
    const canViewAudits = hasPermission(currentUser, "audit_logs_view");

    const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
    const [overview, setOverview] = useState(null);
    const [overviewLoading, setOverviewLoading] = useState(true);
    const [overviewError, setOverviewError] = useState("");

    const loadOverview = useCallback(() => {
        setOverviewLoading(true);
        setOverviewError("");
        axios
            .get("/admin/dashboard-overview")
            .then((res) => {
                if (res.data?.data) setOverview(res.data.data);
            })
            .catch((err) => {
                setOverviewError(
                    err.response?.data?.message ||
                        "Failed to load live dashboard overview metrics."
                );
            })
            .finally(() => {
                setOverviewLoading(false);
            });
    }, []);

    useEffect(() => {
        if (canViewEvents) dispatch(fetchAllEvents());
        if (canViewUsers) dispatch(fetchAllUsers());
        if (canViewApplications) dispatch(fetchOrganizerApplications());
        let active = true;
        axios
            .get("/admin/dashboard-overview")
            .then((res) => {
                if (active && res.data?.data) setOverview(res.data.data);
            })
            .catch((err) => {
                if (active) {
                    setOverviewError(
                        err.response?.data?.message ||
                            "Failed to load live dashboard overview metrics."
                    );
                }
            })
            .finally(() => {
                if (active) setOverviewLoading(false);
            });
        return () => {
            active = false;
        };
    }, [dispatch, canViewEvents, canViewUsers, canViewApplications]);

    const stats = useMemo(() => {
        const ovStats = overview?.stats;
        const totalUsers = ovStats?.totalUsers ?? users.length;
        const activeOrganizers =
            ovStats?.activeOrganizers ??
            users.filter((u) => u.role === "organizer" && u.organizerProfile?.status === "approved").length;
        const totalEvents = ovStats?.totalEvents ?? events.length;
        const approvedEvents = ovStats?.approvedEvents ?? events.filter((e) => e.approvalStatus === "approved").length;
        const pendingEvents = ovStats?.pendingEvents ?? events.filter((e) => e.approvalStatus === "pending").length;
        const rejectedEvents = ovStats?.rejectedEvents ?? events.filter((e) => e.approvalStatus === "rejected").length;
        const pendingApps = ovStats?.pendingApps ?? applications.filter((a) => a.organizerProfile?.status === "pending").length;
        const rawRevenue = ovStats?.totalRevenue ?? events.reduce(
            (sum, e) =>
                sum +
                (e.tickets || []).reduce((tSum, t) => tSum + Number(t.price || 0) * Number(t.sold || 0), 0),
            0
        );
        const revCurr = ovStats?.revenueCurrency || "INR";
        const convertedRevenue = convertCurrency(rawRevenue, revCurr, currency);
        const totalRevenue = convertedRevenue !== null ? convertedRevenue : rawRevenue;

        return {
            totalUsers,
            activeOrganizers,
            totalEvents,
            approvedEvents,
            pendingEvents,
            rejectedEvents,
            pendingApps,
            totalRevenue,
            revenueCurrency: convertedRevenue !== null ? currency : revCurr,
            unresolvedErrors: ovStats?.unresolvedErrors ?? 0,
            pendingCategories: ovStats?.pendingCategories ?? 0,
        };
    }, [overview, users, events, applications, currency]);

    const revenueChartRows = useMemo(() => {
        const source = overview?.charts?.revenueByEvent || events.slice(0, 6).map((e) => ({
            _id: e._id,
            title: e.title,
            revenueInr: (e.tickets || []).reduce((s, t) => s + Number(t.price || 0) * Number(t.sold || 0), 0),
            bookingsCount: Number(e.bookingsCount || 0),
        }));
        const rows = source.map((row) => {
            const conv = convertCurrency(row.revenueInr || 0, "INR", currency);
            return {
                ...row,
                revenue: conv !== null ? conv : (row.revenueInr || 0),
            };
        });
        const maxRevenue = Math.max(1, ...rows.map((r) => r.revenue));
        return { rows, maxRevenue };
    }, [overview, events, currency]);

    const donutStats = useMemo(() => {
        const total = Math.max(1, stats.approvedEvents + stats.pendingEvents + stats.rejectedEvents);
        const approvedDeg = Math.round((stats.approvedEvents / total) * 360);
        const pendingDeg = Math.round((stats.pendingEvents / total) * 360);
        const roles = overview?.charts?.userRoles || {
            users: users.filter((u) => u.role === "user").length,
            organizers: stats.activeOrganizers,
            admins: users.filter((u) => ["admin", "headAdmin"].includes(u.role)).length,
        };
        return { approvedDeg, pendingDeg, roles };
    }, [overview, stats, users]);

    const recentAdminActions = useMemo(
        () => overview?.recentAdminActions || [],
        [overview]
    );

    const systemAlerts = useMemo(() => {
        if (overview?.systemAlerts) return overview.systemAlerts;
        const fallback = [];
        if (stats.pendingEvents > 0) {
            fallback.push({
                id: "fallback_pe",
                severity: "info",
                title: `${stats.pendingEvents} Event(s) Pending`,
                message: "Review queued events for approval.",
                link: "/admin/events",
                timestamp: new Date(),
            });
        }
        if (stats.pendingApps > 0) {
            fallback.push({
                id: "fallback_pa",
                severity: "info",
                title: `${stats.pendingApps} Organizer App(s) Pending`,
                message: "Review organizer verification requests.",
                link: "/admin/applications",
                timestamp: new Date(),
            });
        }
        return fallback;
    }, [overview, stats.pendingEvents, stats.pendingApps]);

    const pendingEventsList = useMemo(() => {
        return events.filter((e) => e.approvalStatus === "pending").slice(0, 5);
    }, [events]);

    const pendingAppsList = useMemo(() => {
        return applications.filter((a) => a.organizerProfile?.status === "pending").slice(0, 5);
    }, [applications]);

    const recentUsers = useMemo(() => {
        return users.slice(0, 5);
    }, [users]);

    const sidebarCounts = useMemo(
        () => ({
            pendingEvents: stats.pendingEvents,
            pendingApps: stats.pendingApps,
            unresolvedErrors: stats.unresolvedErrors,
            pendingCategories: stats.pendingCategories,
        }),
        [stats.pendingEvents, stats.pendingApps, stats.unresolvedErrors, stats.pendingCategories]
    );

    return (
        <AdminShell
            counts={sidebarCounts}
            onOpenCategories={canManageCategories ? () => setCategoriesModalOpen(true) : null}
        >
            <main className="py-6 lg:py-8 flex-1 min-w-0">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                    {/* ================= HEADER ================= */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
                                Admin Dashboard
                            </h1>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                Executive overview, live moderation queues, and platform health
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            {canManageCategories && (
                                <button
                                    type="button"
                                    onClick={() => setCategoriesModalOpen(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition shadow-2xs cursor-pointer"
                                >
                                    <CategoriesIcon size={16} className="text-purple-600 dark:text-purple-400" />
                                    <span>Categories</span>
                                    {stats.pendingCategories > 0 && (
                                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-400 text-gray-900 leading-none">
                                            {stats.pendingCategories}
                                        </span>
                                    )}
                                </button>
                            )}

                            {canViewUsers && (
                                <Link
                                    to="/admin/users"
                                    className="inline-flex items-center gap-2 bg-linear-to-r from-purple-600 to-pink-600 text-white px-4 py-2 rounded-lg shadow-sm hover:shadow-md transition text-sm font-medium"
                                >
                                    <UsersIcon size={16} />
                                    <span>Manage Users</span>
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* ================= STATUS / ERROR BANNERS ================= */}
                    {overviewLoading && !overview && (
                        <div className="rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/70 dark:bg-purple-950/30 px-4 py-3 text-xs font-medium text-purple-800 dark:text-purple-200 flex items-center gap-2.5">
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-purple-600 border-t-transparent animate-spin shrink-0" />
                            <span>Loading live platform overview metrics...</span>
                        </div>
                    )}

                    {overviewError && (
                        <div
                            role="alert"
                            className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300"
                        >
                            <span>{overviewError}</span>
                            <button
                                type="button"
                                onClick={loadOverview}
                                disabled={overviewLoading}
                                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                            >
                                {overviewLoading ? "Retrying..." : "Retry"}
                            </button>
                        </div>
                    )}

                    {/* ================= 6 AUTHORITATIVE KPI CARDS ================= */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center gap-4">
                            <div className="w-11 h-11 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400">
                                <UsersIcon size={22} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">Total Users</p>
                                <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{stats.totalUsers}</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center gap-4">
                            <div className="w-11 h-11 bg-teal-100 dark:bg-teal-900/30 rounded-lg flex items-center justify-center shrink-0 text-teal-600 dark:text-teal-400">
                                <ConfirmedIcon size={22} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">Active Organizers</p>
                                <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{stats.activeOrganizers}</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center gap-4">
                            <div className="w-11 h-11 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center shrink-0 text-green-600 dark:text-green-400">
                                <TotalEventsIcon size={22} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">Total Events</p>
                                <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{stats.totalEvents}</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-xs flex items-center gap-4">
                            <div className="w-11 h-11 bg-emerald-100 dark:bg-emerald-900/30 rounded-lg flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
                                <MoneyIcon size={22} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">Total Revenue</p>
                                <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">
                                    {formatMoney({
                                        amount: stats.totalRevenue,
                                        fromCurrency: stats.revenueCurrency,
                                        toCurrency: currency,
                                        locale: language,
                                        allowZero: true,
                                    })}
                                </p>
                            </div>
                        </div>

                        <Link
                            to="/admin/events"
                            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-amber-300 dark:hover:border-amber-700 rounded-xl p-5 shadow-xs flex items-center gap-4 transition"
                        >
                            <div className="w-11 h-11 bg-yellow-100 dark:bg-yellow-900/30 rounded-lg flex items-center justify-center shrink-0 text-yellow-600 dark:text-yellow-400">
                                <PendingIcon size={22} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">Pending Events</p>
                                <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{stats.pendingEvents}</p>
                            </div>
                        </Link>

                        <Link
                            to="/admin/applications"
                            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-purple-300 dark:hover:border-purple-700 rounded-xl p-5 shadow-xs flex items-center gap-4 transition"
                        >
                            <div className="w-11 h-11 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center shrink-0 text-purple-600 dark:text-purple-400">
                                <AttendeesIcon size={22} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 font-medium">Pending Apps</p>
                                <p className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{stats.pendingApps}</p>
                            </div>
                        </Link>
                    </div>

                    {/* ================= ROW 1: REVENUE & MODERATION CHARTS ================= */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                        <div className="lg:col-span-7 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-3 mb-4">
                                <div>
                                    <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100">
                                        Platform Revenue by Top Events
                                    </h2>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Gross ticket sales converted to {currency}
                                    </p>
                                </div>
                                {canViewAnalytics && (
                                    <Link to="/analytics" className="text-xs font-medium text-purple-600 dark:text-purple-400 hover:underline shrink-0">
                                        Detailed Analytics →
                                    </Link>
                                )}
                            </div>
                            {revenueChartRows.rows.length === 0 ? (
                                <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                                    No event revenue data recorded yet.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {revenueChartRows.rows.map((row) => {
                                        const widthPct = Math.max(6, Math.round((row.revenue / revenueChartRows.maxRevenue) * 100));
                                        return (
                                            <div key={row._id} className="space-y-1">
                                                <div className="flex justify-between gap-2 text-xs">
                                                    <span className="font-medium text-gray-800 dark:text-gray-200 truncate">
                                                        {row.title}
                                                    </span>
                                                    <span className="font-semibold text-gray-700 dark:text-gray-300 shrink-0">
                                                        {formatMoney({ amount: row.revenue, fromCurrency: currency, toCurrency: currency, locale: language, allowZero: true })} • {row.bookingsCount} sold
                                                    </span>
                                                </div>
                                                <div className="w-full h-2.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-linear-to-r from-indigo-600 to-purple-500 rounded-full transition-all"
                                                        style={{ width: `${row.revenue > 0 ? widthPct : 4}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="lg:col-span-5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
                            <div>
                                <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100">
                                    Event Moderation &amp; User Roles
                                </h2>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-5">
                                    Live event approval breakdown and active account roles
                                </p>
                                <div className="flex items-center gap-6">
                                    <div
                                        className="w-24 h-24 rounded-full shrink-0 flex items-center justify-center"
                                        style={{
                                            background: `conic-gradient(#10b981 0deg ${donutStats.approvedDeg}deg, #f59e0b ${donutStats.approvedDeg}deg ${donutStats.approvedDeg + donutStats.pendingDeg}deg, #ef4444 ${donutStats.approvedDeg + donutStats.pendingDeg}deg 360deg)`,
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
                                            <span className="font-semibold text-gray-900 dark:text-gray-100">{stats.approvedEvents}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-amber-600 dark:text-amber-400 font-medium">● Pending</span>
                                            <span className="font-semibold text-gray-900 dark:text-gray-100">{stats.pendingEvents}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-red-600 dark:text-red-400 font-medium">● Rejected</span>
                                            <span className="font-semibold text-gray-900 dark:text-gray-100">{stats.rejectedEvents}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5 pt-4 border-t border-gray-100 dark:border-gray-700 grid grid-cols-3 gap-2 text-center text-xs">
                                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/30">
                                    <p className="text-blue-700 dark:text-blue-300">Attendees</p>
                                    <p className="font-bold text-gray-900 dark:text-gray-100">{donutStats.roles.users}</p>
                                </div>
                                <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/30">
                                    <p className="text-teal-700 dark:text-teal-300">Organizers</p>
                                    <p className="font-bold text-gray-900 dark:text-gray-100">{donutStats.roles.organizers}</p>
                                </div>
                                <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/30">
                                    <p className="text-purple-700 dark:text-purple-300">Admins</p>
                                    <p className="font-bold text-gray-900 dark:text-gray-100">{donutStats.roles.admins}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ================= ROW 2: PENDING QUEUES & RECENT USERS ================= */}
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-stretch">
                        {/* Events Awaiting Review */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
                                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                    Events Awaiting Review ({stats.pendingEvents})
                                </h2>
                                {canViewEvents && (
                                    <Link
                                        to="/admin/events"
                                        className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-medium shrink-0"
                                    >
                                        Review All →
                                    </Link>
                                )}
                            </div>

                            <div className="flex-1 flex flex-col justify-start">
                                {pendingEventsList.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400 my-auto">
                                        No events currently pending approval.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                        {pendingEventsList.map((e) => (
                                            <div
                                                key={e._id}
                                                className="px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-700/40 flex items-center justify-between gap-3 transition"
                                            >
                                                <div className="min-w-0">
                                                    <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-sm truncate">
                                                        {e.title}
                                                    </h3>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                        Event Date: {formatDate(e.date)}
                                                    </p>
                                                </div>
                                                <Link
                                                    to="/admin/events"
                                                    className="px-2.5 py-1 bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded-lg text-xs font-semibold hover:bg-purple-100 dark:hover:bg-purple-900/60 transition shrink-0"
                                                >
                                                    Moderate
                                                </Link>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Organizer Applications Pending */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
                                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                    Organizer Apps ({stats.pendingApps})
                                </h2>
                                {canViewApplications && (
                                    <Link
                                        to="/admin/applications"
                                        className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-medium shrink-0"
                                    >
                                        Review All →
                                    </Link>
                                )}
                            </div>

                            <div className="flex-1 flex flex-col justify-start">
                                {pendingAppsList.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400 my-auto">
                                        No applications pending.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                        {pendingAppsList.map((a) => (
                                            <div key={a._id} className="px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-700/40 flex items-center justify-between gap-3 transition">
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-gray-900 dark:text-gray-100 text-sm truncate">
                                                        {a.profile?.firstName} {a.profile?.lastName}
                                                    </p>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">{a.email}</p>
                                                </div>
                                                <Link
                                                    to="/admin/applications"
                                                    className="px-2.5 py-1 bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded-lg text-xs font-semibold hover:bg-purple-100 dark:hover:bg-purple-900/60 transition shrink-0"
                                                >
                                                    Review
                                                </Link>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Recent Users */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col md:col-span-2 xl:col-span-1">
                            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
                                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                    Recent Users
                                </h2>
                                {canViewUsers && (
                                    <Link
                                        to="/admin/users"
                                        className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-medium shrink-0"
                                    >
                                        Manage All →
                                    </Link>
                                )}
                            </div>

                            <div className="flex-1 flex flex-col justify-start">
                                {users.length === 0 ? (
                                    <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400 my-auto">
                                        No users registered yet.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                        {recentUsers.map((u) => (
                                            <div
                                                key={u._id}
                                                className="px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-700/40 flex items-center justify-between gap-3 transition"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-medium text-sm text-gray-900 dark:text-gray-100 truncate">
                                                        {u.profile?.firstName ? `${u.profile.firstName} ${u.profile?.lastName || ""}` : u.email}
                                                    </p>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{u.email}</p>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full capitalize font-medium text-[11px] ${
                                                            u.role === "headAdmin" || u.role === "admin"
                                                                ? "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300"
                                                                : u.role === "organizer"
                                                                ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                                                                : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300"
                                                        }`}
                                                    >
                                                        {u.role}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ================= ROW 3: RECENT AUDIT & SYSTEM ALERTS ================= */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                        {/* Recent Admin Actions */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
                                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                    Recent Admin Actions
                                </h2>
                                {canViewAudits && (
                                    <Link to="/admin/audit-logs" className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-medium shrink-0">
                                        Audit Logs →
                                    </Link>
                                )}
                            </div>
                            <div className="divide-y divide-gray-100 dark:divide-gray-700/60 max-h-80 overflow-y-auto">
                                {recentAdminActions.length === 0 ? (
                                    <p className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
                                        No recent audit actions logged.
                                    </p>
                                ) : (
                                    recentAdminActions.map((log) => (
                                        <div key={log._id} className="px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-700/40 flex items-start justify-between gap-3 transition">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                    {log.action} • <span className="text-purple-600 dark:text-purple-400">{log.resource}</span>
                                                </p>
                                                <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 line-clamp-2">
                                                    {log.description} ({log.actorName})
                                                </p>
                                            </div>
                                            <span className="text-[11px] text-gray-400 dark:text-gray-500 shrink-0 whitespace-nowrap">
                                                {log.timestamp ? formatDateTime(log.timestamp) : ""}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* System Alerts */}
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden flex flex-col">
                            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2">
                                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                    System Alerts ({systemAlerts.length})
                                </h2>
                                {canViewErrors && (
                                    <Link to="/admin/error-logs" className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium shrink-0">
                                        Error Logs →
                                    </Link>
                                )}
                            </div>
                            <div className="divide-y divide-gray-100 dark:divide-gray-700/60 max-h-80 overflow-y-auto">
                                {systemAlerts.length === 0 ? (
                                    <p className="p-8 text-center text-sm text-emerald-700 dark:text-emerald-400 font-medium">
                                        All systems operational — no active alerts.
                                    </p>
                                ) : (
                                    systemAlerts.map((alert) => (
                                        <div key={alert.id} className="px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-700/40 flex items-start justify-between gap-3 transition">
                                            <div className="space-y-0.5 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span
                                                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                                            alert.severity === "critical"
                                                                ? "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300"
                                                                : alert.severity === "warning"
                                                                ? "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                                                                : "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300"
                                                        }`}
                                                    >
                                                        {alert.severity}
                                                    </span>
                                                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                        {alert.title}
                                                    </p>
                                                </div>
                                                <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
                                                    {alert.message}
                                                </p>
                                            </div>
                                            {alert.id === "alert_pending_categories" && canManageCategories ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setCategoriesModalOpen(true)}
                                                    className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shrink-0 cursor-pointer"
                                                >
                                                    Review
                                                </button>
                                            ) : alert.link ? (
                                                <Link
                                                    to={alert.link}
                                                    className="px-2.5 py-1 rounded text-xs font-semibold border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 shrink-0"
                                                >
                                                    Inspect
                                                </Link>
                                            ) : null}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <AdminCategoriesModal
                isOpen={categoriesModalOpen}
                onClose={() => setCategoriesModalOpen(false)}
                onUpdated={loadOverview}
            />
        </AdminShell>
    );
}
