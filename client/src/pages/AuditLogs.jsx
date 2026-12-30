import { useEffect, useState, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import {
    fetchAuditLogs,
    fetchAuditLogById,
    toggleAuditLogMark,
    fetchAuditCleanupPreview,
    executeAuditCleanup,
    clearCurrentLog,
    clearAuditCleanupPreview,
} from "../store/admin/auditLogsSlice";
import {
    buildAuditLogsUrl,
    parseAuditLogsUrl,
} from "../utils/routeUtils";
import { Dropdown, Modal, SearchInput, DatePicker, Input, Toast, Tooltip } from "../ui";
import Pagination from "../components/Pagination";
import {
    BookmarkIcon,
    BookmarkFillIcon,
    DeleteIcon,
    TimeIcon,
} from "../components/Icon";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";
import { usePreferences } from "../hooks/usePreferences";
import { getScrollBehavior } from "../utils/scroll";
import AdminShell from "../layouts/AdminShell";

const PAGE_LIMIT_OPTIONS = [10, 20, 30, 50];
const RETENTION_PRESETS = [7, 14, 30, 60, 90];

const MARKED_OPTIONS = [
    { label: "All", value: "all" },
    { label: "Marked (Preserved)", value: "true" },
    { label: "Unmarked", value: "false" },
];

function extractCleanupCounts(preview) {
    if (!preview) return { toDeleteCount: 0, preservedCount: 0 };
    const toDeleteCount = Number(
        preview.toDeleteCount ??
            preview.deleteCount ??
            preview.deletableCount ??
            preview.unmarkedToDelete ??
            preview.unmarkedCount ??
            0
    );
    const preservedCount = Number(
        preview.preservedCount ??
            preview.markedPreservedCount ??
            preview.markedCount ??
            0
    );
    return {
        toDeleteCount: Number.isFinite(toDeleteCount) ? Math.max(0, toDeleteCount) : 0,
        preservedCount: Number.isFinite(preservedCount) ? Math.max(0, preservedCount) : 0,
    };
}

const ACTION_OPTIONS = [
    { label: "All Actions", value: "all" },
    { label: "Admin Action", value: "ADMIN_ACTION" },
    { label: "Role Change", value: "ROLE_CHANGE" },
    { label: "User Profile Update", value: "USER_PROFILE_UPDATE" },
    { label: "User Password Change", value: "USER_PASSWORD_CHANGE" },
    { label: "Auth Login", value: "AUTH_LOGIN" },
    { label: "Auth Logout", value: "AUTH_LOGOUT" },
    { label: "Auth Register", value: "AUTH_REGISTER" },
    { label: "Event Create", value: "EVENT_CREATE" },
    { label: "Event Update", value: "EVENT_UPDATE" },
    { label: "Event Delete", value: "EVENT_DELETE" },
    { label: "Event Approve", value: "EVENT_APPROVE" },
    { label: "Event Reject", value: "EVENT_REJECT" },
    { label: "Booking Create", value: "BOOKING_CREATE" },
    { label: "Payment Verify", value: "PAYMENT_VERIFY" },
];

const RESOURCE_OPTIONS = [
    { label: "All Resources", value: "all" },
    { label: "Admin", value: "Admin" },
    { label: "User", value: "User" },
    { label: "Event", value: "Event" },
    { label: "Booking", value: "Booking" },
    { label: "Payment", value: "Payment" },
    { label: "Category", value: "Category" },
    { label: "Venue", value: "Venue" },
    { label: "Settings", value: "Settings" },
    { label: "Notification", value: "Notification" },
    { label: "System", value: "System" },
];

const RESULT_OPTIONS = [
    { label: "All Outcomes", value: "all" },
    { label: "Success", value: "success" },
    { label: "Failed", value: "failed" },
];

const SORT_OPTIONS = [
    { label: "Newest First", value: "newest" },
    { label: "Oldest First", value: "oldest" },
];

export default function AuditLogs() {
    usePageTitle("Audit Logs");
    const { formatDate, formatTime, formatDateTime } = usePreferences();
    const dispatch = useDispatch();
    const location = useLocation();
    const navigate = useNavigate();

    const currentUser = useSelector((state) => state.auth.user);
    const {
        list = [],
        total = 0,
        page = 1,
        limit = 20,
        totalPages = 1,
        markedCount = 0,
        retentionDays: storeRetentionDays = 30,
        loading,
        currentLog,
        markingIds = {},
        cleanupPreview,
        cleanupPreviewLoading,
        cleanupExecuting,
        cleanupError,
    } = useSelector((state) => state.auditLogs || {});

    // Permissions
    const canViewDetails = hasPermission(currentUser, "audit_logs_details");
    const canManageAuditLogs =
        hasPermission(currentUser, "audit_logs_manage") ||
        hasPermission(currentUser, "settings_manage") ||
        hasPermission(currentUser, "permissions_manage") ||
        currentUser?.role === "headAdmin";

    // Parse filters from semantic URL pathname
    const urlFilters = useMemo(
        () => parseAuditLogsUrl(location.pathname, location.search),
        [location.pathname, location.search]
    );

    const [search, setSearch] = useState(urlFilters.search || "");
    const [actionFilter, setActionFilter] = useState(urlFilters.action || "all");
    const [resourceFilter, setResourceFilter] = useState(urlFilters.resource || "all");
    const [statusFilter, setStatusFilter] = useState(urlFilters.status || "all");
    const [markedFilter, setMarkedFilter] = useState(urlFilters.marked || "all");
    const [dateFrom, setDateFrom] = useState(urlFilters.dateFrom || "");
    const [dateTo, setDateTo] = useState(urlFilters.dateTo || "");
    const [sortBy, setSortBy] = useState(urlFilters.sortBy || "newest");
    const [pageLimit, setPageLimit] = useState(urlFilters.limit || 20);
    const [currentPage, setCurrentPage] = useState(urlFilters.page || 1);

    const [selectedRecord, setSelectedRecord] = useState(null);
    const [toast, setToast] = useState(null);

    // Cleanup Modal State
    const [isCleanupOpen, setIsCleanupOpen] = useState(false);
    const [cleanupRetentionDays, setCleanupRetentionDays] = useState(30);

    // Sync state with URL when location changes
    const [prevUrlFilters, setPrevUrlFilters] = useState(urlFilters);
    if (prevUrlFilters !== urlFilters) {
        setPrevUrlFilters(urlFilters);
        if (!urlFilters.detailId) {
            setSearch(urlFilters.search || "");
            setActionFilter(urlFilters.action || "all");
            setResourceFilter(urlFilters.resource || "all");
            setStatusFilter(urlFilters.status || "all");
            setMarkedFilter(urlFilters.marked || "all");
            setDateFrom(urlFilters.dateFrom || "");
            setDateTo(urlFilters.dateTo || "");
            setSortBy(urlFilters.sortBy || "newest");
            setPageLimit(urlFilters.limit || 20);
            setCurrentPage(urlFilters.page || 1);
            setSelectedRecord(null);
        }
    }

    useEffect(() => {
        if (urlFilters.detailId) {
            dispatch(fetchAuditLogById(urlFilters.detailId));
            return;
        }
        dispatch(clearCurrentLog());
    }, [urlFilters.detailId, dispatch]);

    const buildQueryParams = useCallback(
        (overrides = {}) => ({
            page: currentPage,
            limit: pageLimit,
            search,
            action: actionFilter !== "all" ? actionFilter : undefined,
            resource: resourceFilter !== "all" ? resourceFilter : undefined,
            status: statusFilter !== "all" ? statusFilter : undefined,
            marked: markedFilter !== "all" ? markedFilter : undefined,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
            sortBy,
            ...overrides,
        }),
        [
            currentPage,
            pageLimit,
            search,
            actionFilter,
            resourceFilter,
            statusFilter,
            markedFilter,
            dateFrom,
            dateTo,
            sortBy,
        ]
    );

    // Fetch audit logs on filter changes
    useEffect(() => {
        dispatch(fetchAuditLogs(buildQueryParams()));
    }, [dispatch, buildQueryParams]);

    // Push new semantic URL without ? or =
    const updateSemanticUrl = (newFilters) => {
        const target = {
            search,
            action: actionFilter,
            resource: resourceFilter,
            status: statusFilter,
            marked: markedFilter,
            dateFrom,
            dateTo,
            sortBy,
            limit: pageLimit,
            page: currentPage,
            ...newFilters,
        };
        const nextUrl = buildAuditLogsUrl(target);
        navigate(nextUrl, { replace: true });
    };

    const handleSearchChange = (val) => {
        setSearch(val);
        setCurrentPage(1);
        updateSemanticUrl({ search: val, page: 1 });
    };

    const handleActionChange = (val) => {
        setActionFilter(val);
        setCurrentPage(1);
        updateSemanticUrl({ action: val, page: 1 });
    };

    const handleResourceChange = (val) => {
        setResourceFilter(val);
        setCurrentPage(1);
        updateSemanticUrl({ resource: val, page: 1 });
    };

    const handleStatusChange = (val) => {
        setStatusFilter(val);
        setCurrentPage(1);
        updateSemanticUrl({ status: val, page: 1 });
    };

    const handleMarkedFilterChange = (val) => {
        setMarkedFilter(val);
        setCurrentPage(1);
        updateSemanticUrl({ marked: val, page: 1 });
    };

    const handleSortChange = (val) => {
        setSortBy(val);
        updateSemanticUrl({ sortBy: val });
    };

    const handleLimitChange = (newLimit) => {
        const safeLimit = PAGE_LIMIT_OPTIONS.includes(Number(newLimit)) ? Number(newLimit) : 20;
        setPageLimit(safeLimit);
        setCurrentPage(1);
        updateSemanticUrl({ limit: safeLimit, page: 1 });
    };

    const handleDateFromChange = (valOrEvent) => {
        const val = typeof valOrEvent === "string" ? valOrEvent : (valOrEvent?.target?.value ?? "");
        setDateFrom(val);
        setCurrentPage(1);
        updateSemanticUrl({ dateFrom: val, page: 1 });
    };

    const handleDateToChange = (valOrEvent) => {
        const val = typeof valOrEvent === "string" ? valOrEvent : (valOrEvent?.target?.value ?? "");
        setDateTo(val);
        setCurrentPage(1);
        updateSemanticUrl({ dateTo: val, page: 1 });
    };

    const handlePageChange = (newPage) => {
        if (newPage < 1 || newPage > totalPages) return;
        setCurrentPage(newPage);
        updateSemanticUrl({ page: newPage });
        window.scrollTo({ top: 0, behavior: getScrollBehavior("smooth") });
    };

    const handleOpenDetail = (record) => {
        if (!canViewDetails) return;
        setSelectedRecord(record);
        updateSemanticUrl({ detailId: record._id });
    };

    const handleCloseDetail = () => {
        setSelectedRecord(null);
        dispatch(clearCurrentLog());
        updateSemanticUrl({ detailId: null });
    };

    const handleToggleMark = async (record, e) => {
        if (e) e.stopPropagation();
        if (!canManageAuditLogs || !record?._id) return;
        const nextMarked = !record.isMarked;
        try {
            await dispatch(toggleAuditLogMark({ id: record._id, isMarked: nextMarked })).unwrap();
            setToast({
                message: nextMarked
                    ? "Audit entry marked & preserved from automatic cleanup."
                    : "Audit entry unmarked and eligible for retention cleanup.",
                type: "success",
            });
            if (markedFilter !== "all") {
                dispatch(fetchAuditLogs(buildQueryParams()));
            }
        } catch (err) {
            setToast({
                message: typeof err === "string" ? err : "Failed to update preserve flag",
                type: "error",
            });
        }
    };

    const handleOpenCleanupModal = () => {
        if (!canManageAuditLogs) return;
        const defaultDays = Number(storeRetentionDays) > 0 ? Number(storeRetentionDays) : 30;
        setCleanupRetentionDays(defaultDays);
        setIsCleanupOpen(true);
        dispatch(fetchAuditCleanupPreview({ retentionDays: defaultDays }));
    };

    const handleCloseCleanupModal = () => {
        if (cleanupExecuting) return;
        setIsCleanupOpen(false);
        dispatch(clearAuditCleanupPreview());
    };

    const handleRetentionDaysChange = (rawDays) => {
        const parsed = Math.max(1, Math.min(365, Number(rawDays) || 30));
        setCleanupRetentionDays(parsed);
        dispatch(fetchAuditCleanupPreview({ retentionDays: parsed }));
    };

    const handleConfirmCleanup = async () => {
        if (!canManageAuditLogs || cleanupExecuting) return;
        try {
            const res = await dispatch(
                executeAuditCleanup({ retentionDays: cleanupRetentionDays })
            ).unwrap();
            const deletedCount = Number(res?.deletedCount ?? res?.deleted ?? 0);
            const preservedAfter = Number(
                res?.preservedCount ?? res?.markedCount ?? markedCount ?? 0
            );
            setIsCleanupOpen(false);
            dispatch(clearAuditCleanupPreview());
            setCurrentPage(1);
            dispatch(fetchAuditLogs(buildQueryParams({ page: 1 })));
            setToast({
                message: `Cleanup complete: deleted ${deletedCount} old audit log${deletedCount === 1 ? "" : "s"}, preserved ${preservedAfter} marked entr${preservedAfter === 1 ? "y" : "ies"}.`,
                type: "success",
            });
        } catch (err) {
            setToast({
                message: typeof err === "string" ? err : "Failed to clean old audit logs",
                type: "error",
            });
        }
    };

    const activeDetailRecord = useMemo(() => {
        const target = selectedRecord || (urlFilters.detailId ? currentLog : null);
        if (!target) return null;
        if (currentLog && currentLog._id === target._id) return currentLog;
        return list.find((item) => item._id === target._id) || target;
    }, [selectedRecord, urlFilters.detailId, currentLog, list]);

    const previewCounts = useMemo(() => extractCleanupCounts(cleanupPreview), [cleanupPreview]);

    const getActionBadge = (act = "") => {
        const colorMap = {
            ADMIN_ACTION: "bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
            ROLE_CHANGE: "bg-indigo-100 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60",
            USER_PROFILE_UPDATE: "bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
            USER_PASSWORD_CHANGE: "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
            AUTH_LOGIN: "bg-teal-100 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
            AUTH_LOGOUT: "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700",
            AUTH_REGISTER: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
            EVENT_CREATE: "bg-green-100 dark:bg-green-950/50 text-green-800 dark:text-green-300 border-green-200 dark:border-green-800/60",
            EVENT_APPROVE: "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
            EVENT_REJECT: "bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800/60",
            EVENT_DELETE: "bg-rose-100 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
            BOOKING_CREATE: "bg-cyan-100 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800/60",
            PAYMENT_VERIFY: "bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
        };

        const classes = colorMap[act] || "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700";
        return (
            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${classes}`}>
                {act.replace(/_/g, " ")}
            </span>
        );
    };

    return (
        <AdminShell>
            <div className="pb-16 bg-gray-50 dark:bg-gray-900 flex-1 py-6 lg:py-8 min-w-0">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-gray-200 dark:border-gray-700">
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Audit Logs</h1>
                            <span className="text-xs px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800">
                                {total} Immutable Entries
                            </span>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Tamper-evident administrative action history, role modifications, and privileged event trail
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                        {canManageAuditLogs && (
                            <button
                                type="button"
                                onClick={handleOpenCleanupModal}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 transition cursor-pointer shadow-2xs"
                            >
                                <DeleteIcon size={14} />
                                Clean Old Logs
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                dispatch(fetchAuditLogs(buildQueryParams()));
                            }}
                            className="px-4 py-2 text-xs font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition cursor-pointer shadow-2xs"
                        >
                            Refresh
                        </button>
                    </div>
                </div>

                {/* Retention & Preservation Banner */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 text-xs">
                    <div className="flex flex-wrap items-center gap-2.5 text-teal-900 dark:text-teal-200">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 font-semibold border border-teal-200 dark:border-teal-700">
                            <TimeIcon size={12} />
                            Retention: {storeRetentionDays || 30}d
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800">
                            <BookmarkFillIcon size={11} />
                            Preserved: {markedCount}
                        </span>
                        <span className="text-teal-800/80 dark:text-teal-300/80">
                            Mark critical compliance records to preserve them during scheduled or manual cleanup.
                        </span>
                    </div>
                </div>

                {/* Filter and Control Bar */}
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4 shadow-2xs space-y-4">
                    {/* Top Row: Search */}
                    <div className="max-w-md">
                        <SearchInput
                            value={search}
                            onChange={handleSearchChange}
                            placeholder="Search by IP, user agent, actor, or action..."
                        />
                    </div>

                    {/* Bottom Row: Action, Resource, Outcome, Preservation, Dates, Sorting */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                        {/* Action Dropdown */}
                        <div>
                            <label htmlFor="audit-logs-action" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Action
                            </label>
                            <Dropdown
                                id="audit-logs-action"
                                value={actionFilter}
                                onChange={handleActionChange}
                                options={ACTION_OPTIONS}
                                variant="form"
                            />
                        </div>

                        {/* Resource Dropdown */}
                        <div>
                            <label htmlFor="audit-logs-resource" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Resource
                            </label>
                            <Dropdown
                                id="audit-logs-resource"
                                value={resourceFilter}
                                onChange={handleResourceChange}
                                options={RESOURCE_OPTIONS}
                                variant="form"
                            />
                        </div>

                        {/* Outcome Dropdown */}
                        <div>
                            <label htmlFor="audit-logs-outcome" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Outcome
                            </label>
                            <Dropdown
                                id="audit-logs-outcome"
                                value={statusFilter}
                                onChange={handleStatusChange}
                                options={RESULT_OPTIONS}
                                variant="form"
                            />
                        </div>

                        {/* Marked / Preserved Dropdown */}
                        <div>
                            <label htmlFor="audit-logs-preservation" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Preservation
                            </label>
                            <Dropdown
                                id="audit-logs-preservation"
                                value={markedFilter}
                                onChange={handleMarkedFilterChange}
                                options={MARKED_OPTIONS}
                                variant="form"
                            />
                        </div>

                        {/* From Date */}
                        <div>
                            <DatePicker
                                label="From Date"
                                labelClassName="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1"
                                placeholder="Start date"
                                value={dateFrom}
                                max={dateTo || undefined}
                                onChange={handleDateFromChange}
                                variant="admin"
                                size="md"
                            />
                        </div>

                        {/* To Date */}
                        <div>
                            <DatePicker
                                label="To Date"
                                labelClassName="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1"
                                placeholder="End date"
                                value={dateTo}
                                min={dateFrom || undefined}
                                onChange={handleDateToChange}
                                variant="admin"
                                size="md"
                            />
                        </div>

                        {/* Sort Dropdown */}
                        <div>
                            <label htmlFor="audit-logs-order" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Order
                            </label>
                            <Dropdown
                                id="audit-logs-order"
                                value={sortBy}
                                onChange={handleSortChange}
                                options={SORT_OPTIONS}
                                variant="form"
                            />
                        </div>
                    </div>
                </div>

                {/* Audit Records Table */}
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xs overflow-hidden">
                    {loading && list.length === 0 ? (
                        <div className="p-12 text-center text-gray-500 dark:text-gray-400 text-sm">
                            Loading audit history...
                        </div>
                    ) : list.length === 0 ? (
                        <div className="p-12 text-center space-y-2">
                            <p className="text-gray-600 dark:text-gray-300 font-medium">No audit entries match criteria</p>
                            <p className="text-xs text-gray-400 dark:text-gray-500">All administrative operations will appear here.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead className="bg-gray-50/80 dark:bg-gray-900/60 border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 uppercase tracking-wider font-semibold">
                                    <tr>
                                        <th className="py-3.5 px-4">Timestamp</th>
                                        <th className="py-3.5 px-4">Actor (WHO)</th>
                                        <th className="py-3.5 px-3">Action (WHAT)</th>
                                        <th className="py-3.5 px-3">Resource (WHICH)</th>
                                        <th className="py-3.5 px-3">Outcome</th>
                                        <th className="py-3.5 px-4">Network IP</th>
                                        <th className="py-3.5 px-4 text-right">Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                    {list.map((log) => {
                                        const actor = log.userId;
                                        const actorName = actor?.profile?.firstName
                                            ? `${actor.profile.firstName} ${actor.profile.lastName || ""}`
                                            : actor?.email || "System / Guest";

                                        return (
                                            <tr
                                                key={log._id}
                                                onClick={() => handleOpenDetail(log)}
                                                className={`hover:bg-gray-50/80 dark:hover:bg-gray-700/40 transition-colors ${
                                                    canViewDetails ? "cursor-pointer" : ""
                                                }`}
                                            >
                                                {/* Timestamp */}
                                                <td className="py-3.5 px-4 text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                                    <div>{formatDate(log.createdAt)}</div>
                                                    <div className="text-[11px] text-gray-400 dark:text-gray-500">
                                                        {formatTime(log.createdAt)}
                                                    </div>
                                                </td>

                                                {/* Actor */}
                                                <td className="py-3.5 px-4 whitespace-nowrap">
                                                    <div className="font-semibold text-gray-900 dark:text-gray-100">
                                                        {actorName}
                                                    </div>
                                                    <div className="text-[11px] text-gray-400 dark:text-gray-500">
                                                        {actor?.email || actor?.userId || "System"}
                                                    </div>
                                                </td>

                                                {/* Action */}
                                                <td className="py-3.5 px-3 whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        {getActionBadge(log.action)}
                                                        {log.isMarked && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                                                <BookmarkFillIcon size={10} />
                                                                Marked
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Resource */}
                                                <td className="py-3.5 px-3 whitespace-nowrap">
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                                                        {log.resource}
                                                    </span>
                                                </td>

                                                {/* Outcome */}
                                                <td className="py-3.5 px-3 whitespace-nowrap">
                                                    {log.success !== false ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                                                            Success
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                                                            Failed ({log.statusCode || 400})
                                                        </span>
                                                    )}
                                                </td>

                                                {/* Network IP */}
                                                <td className="py-3.5 px-4 text-gray-500 dark:text-gray-400 font-mono text-xs whitespace-nowrap">
                                                    {log.ipAddress || "Localhost"}
                                                </td>

                                                {/* Action Link */}
                                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                                    <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                                                        {canManageAuditLogs && (
                                                            <Tooltip
                                                                content={log.isMarked ? "Unmark (allow cleanup)" : "Preserve from cleanup"}
                                                                variant="admin"
                                                                placement="top"
                                                            >
                                                                <button
                                                                    type="button"
                                                                    disabled={Boolean(markingIds?.[log._id])}
                                                                    onClick={(e) => handleToggleMark(log, e)}
                                                                    aria-label={log.isMarked ? "Unmark (allow cleanup)" : "Preserve from cleanup"}
                                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md transition font-medium cursor-pointer border disabled:opacity-50 ${
                                                                        log.isMarked
                                                                            ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                                                                            : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 hover:text-amber-700 dark:hover:text-amber-300 hover:border-amber-300 dark:hover:border-amber-700"
                                                                    }`}
                                                                >
                                                                    {log.isMarked ? <BookmarkFillIcon size={12} /> : <BookmarkIcon size={12} />}
                                                                    {log.isMarked ? "Marked" : "Preserve"}
                                                                </button>
                                                            </Tooltip>
                                                        )}
                                                        {canViewDetails && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenDetail(log)}
                                                                className="px-2.5 py-1 text-xs text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-md transition font-medium cursor-pointer"
                                                            >
                                                                Inspect
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Pagination with capped page sizes (10, 20, 30, 50) */}
                <Pagination
                    page={page}
                    totalPages={totalPages}
                    total={total}
                    limit={limit || pageLimit}
                    itemLabel="audit entries"
                    limitOptions={PAGE_LIMIT_OPTIONS}
                    onPageChange={handlePageChange}
                    onLimitChange={handleLimitChange}
                />

                {/* Audit Record Detail Modal */}
                {activeDetailRecord && (
                    <Modal
                        isOpen={Boolean(activeDetailRecord)}
                        onClose={handleCloseDetail}
                        title={`Audit Ledger Record: ${activeDetailRecord._id}`}
                        maxWidth="max-w-2xl"
                    >
                        <div className="space-y-6 text-xs text-gray-700 dark:text-gray-300">
                            {/* Immutability Banner */}
                            <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-900 dark:text-amber-200 leading-relaxed">
                                <strong>Immutable Ledger Record:</strong> This entry is permanently archived for security compliance and cannot be modified or altered.
                            </div>

                            {/* Summary Badges */}
                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-gray-50 dark:bg-gray-900/60 rounded-xl border border-gray-200 dark:border-gray-700">
                                <div className="flex flex-wrap items-center gap-2">
                                    {getActionBadge(activeDetailRecord.action)}
                                    {activeDetailRecord.isMarked && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                            <BookmarkFillIcon size={11} />
                                            Preserved
                                        </span>
                                    )}
                                    <span className="font-semibold text-gray-700 dark:text-gray-300">
                                        Resource: {activeDetailRecord.resource}
                                    </span>
                                </div>
                                <div>
                                    {activeDetailRecord.success !== false ? (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                                            Success ({activeDetailRecord.statusCode || 200})
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                                            Failed ({activeDetailRecord.statusCode || 400})
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Actor (WHO) & Resource (WHICH) Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="p-3 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-lg space-y-2">
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100">Actor (WHO)</h4>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Email:</span>{" "}
                                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                                            {activeDetailRecord.userId?.email || "System / Automated"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Role:</span>{" "}
                                        <span className="capitalize text-gray-900 dark:text-gray-100">
                                            {activeDetailRecord.userId?.role || "system"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">User ID:</span>{" "}
                                        <span className="font-mono text-[11px] text-gray-900 dark:text-gray-100">
                                            {activeDetailRecord.userId?.userId || activeDetailRecord.userId?._id || "N/A"}
                                        </span>
                                    </div>
                                </div>

                                <div className="p-3 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-lg space-y-2">
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100">Target & Network (WHEN/WHERE)</h4>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Timestamp:</span>{" "}
                                        <span className="text-gray-900 dark:text-gray-100">{formatDateTime(activeDetailRecord.createdAt)}</span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">IP Address:</span>{" "}
                                        <span className="font-mono text-gray-900 dark:text-gray-100">{activeDetailRecord.ipAddress || "N/A"}</span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Target ID:</span>{" "}
                                        <span className="font-mono text-[11px] text-gray-900 dark:text-gray-100">
                                            {activeDetailRecord.resourceId || "N/A"}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Contextual Details Map */}
                            {activeDetailRecord.details && (
                                <div>
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm mb-1">
                                        Audit Action Context
                                    </h4>
                                    <pre className="p-3 bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200 rounded-lg overflow-x-auto text-[11px] font-mono leading-relaxed max-h-48">
                                        {JSON.stringify(activeDetailRecord.details, null, 2)}
                                    </pre>
                                </div>
                            )}

                            {/* User Agent */}
                            {activeDetailRecord.userAgent && (
                                <div>
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm mb-1">Client User Agent</h4>
                                    <div className="p-2.5 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-600 dark:text-gray-300 font-mono text-[11px] break-all">
                                        {activeDetailRecord.userAgent}
                                    </div>
                                </div>
                            )}

                            {/* Error Message if failure */}
                            {activeDetailRecord.errorMessage && (
                                <div>
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm mb-1">Error Message</h4>
                                    <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg text-rose-800 dark:text-rose-300 font-mono text-[11px]">
                                        {typeof activeDetailRecord.errorMessage === "string"
                                            ? activeDetailRecord.errorMessage
                                            : JSON.stringify(activeDetailRecord.errorMessage)}
                                    </div>
                                </div>
                            )}

                            {/* Modal Footer */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                                <div>
                                    {canManageAuditLogs && (
                                        <button
                                            type="button"
                                            disabled={Boolean(markingIds?.[activeDetailRecord._id])}
                                            onClick={() => handleToggleMark(activeDetailRecord)}
                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition font-semibold cursor-pointer border disabled:opacity-50 ${
                                                activeDetailRecord.isMarked
                                                    ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800 hover:bg-teal-100"
                                                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100"
                                            }`}
                                        >
                                            {activeDetailRecord.isMarked ? (
                                                <BookmarkFillIcon size={13} />
                                            ) : (
                                                <BookmarkIcon size={13} />
                                            )}
                                            {activeDetailRecord.isMarked ? "Marked (Preserved)" : "Preserve Entry"}
                                        </button>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={handleCloseDetail}
                                    className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg text-xs font-semibold hover:bg-gray-300 dark:hover:bg-gray-600 transition cursor-pointer"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </Modal>
                )}

                {/* Admin Confirmation Modal: Clean Old Audit Logs */}
                <Modal
                    isOpen={isCleanupOpen}
                    onClose={handleCloseCleanupModal}
                    title="Clean Old Audit Logs"
                    subtitle="Review deletion and preservation counts before removing unmarked audit entries."
                    maxWidth="max-w-md"
                    loading={cleanupExecuting}
                    footer={
                        <div className="flex items-center justify-end gap-3 w-full">
                            <button
                                type="button"
                                disabled={cleanupExecuting}
                                onClick={handleCloseCleanupModal}
                                className="px-4 py-2 text-xs font-semibold text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={cleanupPreviewLoading || cleanupExecuting}
                                onClick={handleConfirmCleanup}
                                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition cursor-pointer disabled:opacity-50"
                            >
                                {cleanupExecuting ? "Cleaning..." : "Confirm & Clean Logs"}
                            </button>
                        </div>
                    }
                >
                    <div className="space-y-4 text-xs">
                        <div>
                            <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5">
                                Retention Window (Days)
                            </label>
                            <div className="flex flex-wrap items-center gap-1.5 mb-2">
                                {RETENTION_PRESETS.map((days) => (
                                    <button
                                        key={days}
                                        type="button"
                                        onClick={() => handleRetentionDaysChange(days)}
                                        className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition cursor-pointer ${
                                            cleanupRetentionDays === days
                                                ? "bg-purple-600 text-white border-purple-600"
                                                : "bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700"
                                        }`}
                                    >
                                        {days}d
                                    </button>
                                ))}
                            </div>
                            <Input
                                type="number"
                                min={1}
                                max={365}
                                value={cleanupRetentionDays}
                                onChange={(val) => handleRetentionDaysChange(val)}
                                placeholder="Retention days (e.g. 30)"
                            />
                        </div>

                        {cleanupPreviewLoading ? (
                            <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 text-center text-gray-500 dark:text-gray-400">
                                Calculating cleanup impact...
                            </div>
                        ) : cleanupError ? (
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                                {cleanupError}
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="font-semibold text-rose-900 dark:text-rose-200">
                                            Unmarked audit logs older than {cleanupRetentionDays} days
                                        </p>
                                        <p className="text-[11px] text-rose-700 dark:text-rose-300/90 mt-0.5">
                                            Will be permanently deleted
                                        </p>
                                    </div>
                                    <span className="text-lg font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                                        {previewCounts.toDeleteCount}
                                    </span>
                                </div>

                                <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/70 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="font-semibold text-teal-900 dark:text-teal-200">
                                            Marked (preserved) audit logs
                                        </p>
                                        <p className="text-[11px] text-teal-700 dark:text-teal-300/90 mt-0.5">
                                            Protected and will NOT be deleted
                                        </p>
                                    </div>
                                    <span className="text-lg font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                                        {previewCounts.preservedCount}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                </Modal>

                <Toast
                    message={toast?.message}
                    type={toast?.type}
                    onClose={() => setToast(null)}
                />
            </div>
        </div>
        </AdminShell>
    );
}
