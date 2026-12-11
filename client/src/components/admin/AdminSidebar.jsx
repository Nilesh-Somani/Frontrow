import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "../../api/axios";
import { hasPermission } from "../../utils/permissions";
import {
    DashboardIcon,
    EventsIcon,
    UsersIcon,
    BecomeOrganizerIcon,
    UserGroupIcon,
    AnalyticsIcon,
    SecurityIcon,
    ErrorLogsIcon,
    AuditLogsIcon,
    CategoriesIcon,
    GlobeIcon,
} from "../Icon";

// Short-lived client cache so navigating across admin pages retains sidebar badge counts
// without redundant /admin/dashboard-overview calls on every route switch.
let cachedOverviewCounts = null;
let cachedAt = 0;
const CACHE_TTL_MS = 30_000;

export default function AdminSidebar({ counts = null, onOpenCategories }) {
    const { pathname } = useLocation();
    const currentUser = useSelector((state) => state.auth.user);
    const adminEventsStats = useSelector((state) => state.adminEvents?.stats);
    const organizerApplications = useSelector(
        (state) => state.organizerApplications?.applications
    );
    const errorStatusCounts = useSelector((state) => state.errors?.statusCounts);

    const [fetchedCounts, setFetchedCounts] = useState(() => cachedOverviewCounts);

    const canFetchOverview = hasPermission(currentUser, [
        "events_manage",
        "events_approve",
        "users_view",
        "users_manage",
        "analytics_view",
    ]);
    const canManageCategories = hasPermission(currentUser, "categories_manage");

    useEffect(() => {
        if (counts && typeof counts === "object") {
            cachedOverviewCounts = {
                ...(cachedOverviewCounts || {}),
                ...counts,
            };
            cachedAt = Date.now();
            return;
        }

        if (!canFetchOverview) return;
        if (cachedOverviewCounts && Date.now() - cachedAt < CACHE_TTL_MS) {
            return;
        }

        let cancelled = false;
        axios
            .get("/admin/dashboard-overview")
            .then((res) => {
                const s = res.data?.data?.stats;
                if (!cancelled && s) {
                    const nextCounts = {
                        pendingEvents: s.pendingEvents ?? 0,
                        pendingApps: s.pendingApps ?? 0,
                        unresolvedErrors: s.unresolvedErrors ?? 0,
                        pendingCategories: s.pendingCategories ?? 0,
                    };
                    cachedOverviewCounts = {
                        ...(cachedOverviewCounts || {}),
                        ...nextCounts,
                    };
                    cachedAt = Date.now();
                    setFetchedCounts(nextCounts);
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [counts, canFetchOverview]);

    const liveCounts = useMemo(() => {
        const appsPendingFromStore =
            Array.isArray(organizerApplications) && organizerApplications.length > 0
                ? organizerApplications.filter((a) => a.organizerProfile?.status === "pending").length
                : null;

        const errorsPendingFromStore =
            errorStatusCounts && typeof errorStatusCounts.pending === "number"
                ? (errorStatusCounts.pending || 0) + (errorStatusCounts.in_progress || 0)
                : null;

        return {
            pendingEvents:
                counts?.pendingEvents ??
                (typeof adminEventsStats?.pending === "number" && adminEventsStats.total > 0
                    ? adminEventsStats.pending
                    : fetchedCounts?.pendingEvents ?? 0),
            pendingApps:
                counts?.pendingApps ?? appsPendingFromStore ?? fetchedCounts?.pendingApps ?? 0,
            unresolvedErrors:
                counts?.unresolvedErrors ??
                errorsPendingFromStore ??
                fetchedCounts?.unresolvedErrors ??
                0,
            pendingCategories:
                counts?.pendingCategories ?? fetchedCounts?.pendingCategories ?? 0,
        };
    }, [counts, adminEventsStats, organizerApplications, errorStatusCounts, fetchedCounts]);

    const navItems = useMemo(() => {
        const items = [
            {
                id: "overview",
                label: "Overview",
                mobileLabel: "Overview",
                to: "/dashboard",
                icon: DashboardIcon,
                permission: null,
                match: (p) => p === "/dashboard" || p.startsWith("/dashboard/"),
            },
            {
                id: "events",
                label: "Events",
                mobileLabel: "Events",
                to: "/admin/events",
                icon: EventsIcon,
                permission: ["events_manage", "events_approve"],
                badge: liveCounts.pendingEvents,
                badgeTone: "amber",
                match: (p) => p.startsWith("/admin/events"),
            },
            {
                id: "users",
                label: "Users",
                mobileLabel: "Users",
                to: "/admin/users",
                icon: UsersIcon,
                permission: ["users_view", "users_manage"],
                match: (p) => p.startsWith("/admin/users"),
            },
            {
                id: "applications",
                label: "Applications",
                mobileLabel: "Apps",
                to: "/admin/applications",
                icon: BecomeOrganizerIcon,
                permission: ["organizers_manage", "organizers_approve"],
                badge: liveCounts.pendingApps,
                badgeTone: "purple",
                match: (p) => p.startsWith("/admin/applications"),
            },
            {
                id: "attendees",
                label: "Attendees",
                mobileLabel: "Attendees",
                to: "/admin/attendees",
                icon: UserGroupIcon,
                permission: "bookings_manage",
                match: (p) => p.startsWith("/admin/attendees"),
            },
            {
                id: "analytics",
                label: "Analytics",
                mobileLabel: "Analytics",
                to: "/analytics",
                icon: AnalyticsIcon,
                permission: "analytics_view",
                match: (p) => p.startsWith("/analytics"),
            },
            {
                id: "permissions",
                label: "Permissions",
                mobileLabel: "Permissions",
                to: "/admin/permissions",
                icon: SecurityIcon,
                permission: "permissions_manage",
                match: (p) => p.startsWith("/admin/permissions"),
            },
            {
                id: "error-logs",
                label: "Error Logs",
                mobileLabel: "Errors",
                to: "/admin/error-logs",
                icon: ErrorLogsIcon,
                permission: "error_logs_view",
                badge: liveCounts.unresolvedErrors,
                badgeTone: "rose",
                match: (p) => p.startsWith("/admin/error-logs"),
            },
            {
                id: "audit-logs",
                label: "Audit Logs",
                mobileLabel: "Audits",
                to: "/admin/audit-logs",
                icon: AuditLogsIcon,
                permission: "audit_logs_view",
                match: (p) => p.startsWith("/admin/audit-logs"),
            },
            {
                id: "website-settings",
                label: "Website Settings",
                mobileLabel: "Site Settings",
                to: "/admin/settings",
                icon: GlobeIcon,
                permission: ["settings_manage", "permissions_manage"],
                adminOnly: true,
                match: (p) =>
                    p.startsWith("/admin/settings") || p.startsWith("/admin/website-settings"),
            },
        ];

        return items.filter((item) => {
            if (
                item.adminOnly &&
                currentUser?.role !== "admin" &&
                currentUser?.role !== "headAdmin"
            ) {
                return false;
            }
            return !item.permission || hasPermission(currentUser, item.permission);
        });
    }, [currentUser, liveCounts]);

    const badgeToneClasses = {
        amber: "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200",
        purple: "bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-200",
        rose: "bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200",
    };

    const fullName =
        `${currentUser?.profile?.firstName || ""} ${currentUser?.profile?.lastName || ""}`.trim() ||
        currentUser?.email ||
        "Administrator";

    return (
        <>
            {/* Mobile / Tablet Compact Horizontal Pill Bar */}
            <nav
                aria-label="Admin navigation"
                className="lg:hidden sticky top-15 z-30 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-gray-200 dark:border-gray-800"
            >
                <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = item.match(pathname);
                        const hasBadge = typeof item.badge === "number" && item.badge > 0;

                        return (
                            <Link
                                key={item.id}
                                to={item.to}
                                aria-current={active ? "page" : undefined}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition ${
                                    active
                                        ? "bg-purple-600 text-white shadow-xs"
                                        : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                                }`}
                            >
                                <Icon size={14} className="shrink-0" />
                                <span>{item.mobileLabel}</span>
                                {hasBadge && (
                                    <span
                                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold leading-tight ${
                                            active
                                                ? "bg-white/20 text-white"
                                                : badgeToneClasses[item.badgeTone] || badgeToneClasses.purple
                                        }`}
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </Link>
                        );
                    })}

                    {canManageCategories && onOpenCategories && (
                        <button
                            type="button"
                            onClick={onOpenCategories}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-200 dark:border-fuchsia-800/60 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-900/50 transition cursor-pointer"
                        >
                            <CategoriesIcon size={14} className="shrink-0" />
                            <span>Categories</span>
                            {liveCounts.pendingCategories > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-400 text-gray-900">
                                    {liveCounts.pendingCategories}
                                </span>
                            )}
                        </button>
                    )}
                </div>
            </nav>

            {/* Desktop Sticky Left Sidebar */}
            <aside
                aria-label="Admin sidebar"
                className="hidden lg:flex lg:flex-col lg:w-60 xl:w-64 shrink-0 border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/95 lg:sticky lg:top-15 lg:h-[calc(100dvh-3.75rem)] overflow-y-auto"
            >
                <div className="p-4 border-b border-gray-100 dark:border-gray-800">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                            Admin Console
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/60">
                            {currentUser?.role === "headAdmin" ? "Head Admin" : "Admin"}
                        </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {fullName}
                    </p>
                </div>

                <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Admin sections">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = item.match(pathname);
                        const hasBadge = typeof item.badge === "number" && item.badge > 0;

                        return (
                            <Link
                                key={item.id}
                                to={item.to}
                                aria-current={active ? "page" : undefined}
                                className={`group flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-all border ${
                                    active
                                        ? "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-semibold border-purple-200/80 dark:border-purple-800/60 shadow-2xs"
                                        : "text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/70 hover:text-gray-900 dark:hover:text-gray-100 font-medium border-transparent"
                                }`}
                            >
                                <Icon
                                    size={17}
                                    className={`shrink-0 transition-colors ${
                                        active
                                            ? "text-purple-600 dark:text-purple-400"
                                            : "text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-300"
                                    }`}
                                />
                                <span className="truncate">{item.label}</span>
                                {hasBadge && (
                                    <span
                                        className={`ml-auto px-2 py-0.5 rounded-full text-[11px] font-bold leading-none ${
                                            active
                                                ? "bg-purple-600 text-white dark:bg-purple-500"
                                                : badgeToneClasses[item.badgeTone] || badgeToneClasses.purple
                                        }`}
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </nav>

                {canManageCategories && onOpenCategories && (
                    <div className="p-3 border-t border-gray-100 dark:border-gray-800">
                        <button
                            type="button"
                            onClick={onOpenCategories}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-fuchsia-700 dark:text-fuchsia-300 bg-fuchsia-50/70 dark:bg-fuchsia-950/30 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-900/40 border border-fuchsia-200/70 dark:border-fuchsia-800/50 transition cursor-pointer"
                        >
                            <CategoriesIcon size={17} className="shrink-0" />
                            <span className="truncate">Categories</span>
                            {liveCounts.pendingCategories > 0 && (
                                <span className="ml-auto px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-gray-900 leading-none">
                                    {liveCounts.pendingCategories}
                                </span>
                            )}
                        </button>
                    </div>
                )}
            </aside>
        </>
    );
}
