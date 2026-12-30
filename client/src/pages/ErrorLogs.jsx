import { useEffect, useState, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import {
    fetchErrors,
    fetchErrorById,
    updateErrorStatus,
    toggleErrorMark,
    fetchErrorCleanupPreview,
    executeErrorCleanup,
    clearCurrentError,
    clearCleanupPreview,
} from "../store/error/errorSlice";
import {
    buildErrorLogsUrl,
    parseErrorLogsUrl,
} from "../utils/routeUtils";
import { Dropdown, Modal, SearchInput, DatePicker, Select, Input, Toast, Tooltip } from "../ui";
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

const SEVERITY_OPTIONS = [
    { label: "All Severities", value: "all" },
    { label: "Fatal", value: "fatal" },
    { label: "Error", value: "error" },
    { label: "Warning", value: "warn" },
    { label: "Info", value: "info" },
];

const MARKED_OPTIONS = [
    { label: "All", value: "all" },
    { label: "Marked (Preserved)", value: "true" },
    { label: "Unmarked", value: "false" },
];

const SORT_OPTIONS = [
    { label: "Newest First", value: "newest" },
    { label: "Oldest First", value: "oldest" },
];

const STATUS_TABS = [
    { label: "All", value: "all" },
    { label: "Pending", value: "pending" },
    { label: "In Progress", value: "in_progress" },
    { label: "Resolved", value: "resolved" },
];

const ERROR_STATUS_OPTIONS = [
    { label: "Pending", value: "pending" },
    { label: "In Progress", value: "in_progress" },
    { label: "Resolved", value: "resolved" },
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

function getNormalizedErrorStatus(err) {
    if (!err) return "pending";
    if (err.status === "pending" || err.status === "in_progress" || err.status === "resolved") {
        return err.status;
    }
    return err.isResolved ? "resolved" : "pending";
}

function getStatusBadge(status) {
    if (status === "resolved") {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                Resolved
            </span>
        );
    }
    if (status === "in_progress") {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                In Progress
            </span>
        );
    }
    return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600">
            Pending
        </span>
    );
}

export default function ErrorLogs() {
    usePageTitle("Error Logs");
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
        statusCounts = { pending: 0, in_progress: 0, resolved: 0, total: 0 },
        markedCount = 0,
        retentionDays: storeRetentionDays = 30,
        loading,
        currentError,
        markingIds = {},
        cleanupPreview,
        cleanupPreviewLoading,
        cleanupExecuting,
        cleanupError,
    } = useSelector((state) => state.errors || {});

    // Permissions
    const canManageErrors = hasPermission(currentUser, "error_logs_manage");
    const canViewDetails = hasPermission(currentUser, "error_logs_details");

    // Parse filters from semantic URL pathname
    const urlFilters = useMemo(
        () => parseErrorLogsUrl(location.pathname, location.search),
        [location.pathname, location.search]
    );

    const [search, setSearch] = useState(urlFilters.search || "");
    const [statusTab, setStatusTab] = useState(urlFilters.status || "all");
    const [severity, setSeverity] = useState(urlFilters.severity || "all");
    const [markedFilter, setMarkedFilter] = useState(urlFilters.marked || "all");
    const [dateFrom, setDateFrom] = useState(urlFilters.dateFrom || "");
    const [dateTo, setDateTo] = useState(urlFilters.dateTo || "");
    const [sortBy, setSortBy] = useState(urlFilters.sortBy || "newest");
    const [pageLimit, setPageLimit] = useState(urlFilters.limit || 20);
    const [currentPage, setCurrentPage] = useState(urlFilters.page || 1);

    const [selectedError, setSelectedError] = useState(null);
    const [copySuccess, setCopySuccess] = useState(false);
    const [resolvingId, setResolvingId] = useState(null);
    const [feedback, setFeedback] = useState("");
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
            setStatusTab(urlFilters.status || "all");
            setSeverity(urlFilters.severity || "all");
            setMarkedFilter(urlFilters.marked || "all");
            setDateFrom(urlFilters.dateFrom || "");
            setDateTo(urlFilters.dateTo || "");
            setSortBy(urlFilters.sortBy || "newest");
            setPageLimit(urlFilters.limit || 20);
            setCurrentPage(urlFilters.page || 1);
            setSelectedError(null);
        }
    }

    useEffect(() => {
        if (urlFilters.detailId) {
            dispatch(fetchErrorById(urlFilters.detailId));
            return;
        }
        dispatch(clearCurrentError());
    }, [urlFilters.detailId, dispatch]);

    const buildQueryParams = useCallback(
        (overrides = {}) => ({
            page: currentPage,
            limit: pageLimit,
            search,
            status: statusTab !== "all" ? statusTab : undefined,
            severity: severity !== "all" ? severity : undefined,
            marked: markedFilter !== "all" ? markedFilter : undefined,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
            sortBy,
            ...overrides,
        }),
        [currentPage, pageLimit, search, statusTab, severity, markedFilter, dateFrom, dateTo, sortBy]
    );

    // Fetch errors on filter changes
    useEffect(() => {
        dispatch(fetchErrors(buildQueryParams()));
    }, [dispatch, buildQueryParams]);

    // Push new semantic URL without ? or =
    const updateSemanticUrl = (newFilters) => {
        const target = {
            search,
            status: statusTab,
            severity,
            marked: markedFilter,
            dateFrom,
            dateTo,
            sortBy,
            limit: pageLimit,
            page: currentPage,
            ...newFilters,
        };
        const nextUrl = buildErrorLogsUrl(target);
        navigate(nextUrl, { replace: true });
    };

    const handleSearchChange = (val) => {
        setSearch(val);
        setCurrentPage(1);
        updateSemanticUrl({ search: val, page: 1 });
    };

    const handleStatusTabChange = (val) => {
        setStatusTab(val);
        setCurrentPage(1);
        updateSemanticUrl({ status: val, page: 1 });
    };

    const handleSeverityChange = (val) => {
        setSeverity(val);
        setCurrentPage(1);
        updateSemanticUrl({ severity: val, page: 1 });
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

    const handleOpenDetail = (err) => {
        if (!canViewDetails) return;
        setSelectedError(err);
        updateSemanticUrl({ detailId: err._id });
    };

    const handleCloseDetail = () => {
        setSelectedError(null);
        dispatch(clearCurrentError());
        updateSemanticUrl({ detailId: null });
    };

    const handleStatusChange = async (id, nextStatus, e) => {
        if (e) e.stopPropagation();
        if (!canManageErrors || !nextStatus) return;

        setResolvingId(id);
        try {
            await dispatch(updateErrorStatus({ id, status: nextStatus })).unwrap();
            dispatch(fetchErrors(buildQueryParams()));
            const readableLabel =
                nextStatus === "in_progress"
                    ? "In Progress"
                    : nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1);
            setFeedback(`Error status updated to ${readableLabel}.`);
            setTimeout(() => setFeedback(""), 3000);
        } catch (err) {
            setFeedback("Failed to update error status: " + (err || "Unknown error"));
            setTimeout(() => setFeedback(""), 4000);
        } finally {
            setResolvingId(null);
        }
    };

    const handleToggleMark = async (errObj, e) => {
        if (e) e.stopPropagation();
        if (!canManageErrors || !errObj?._id) return;
        const nextMarked = !errObj.isMarked;
        try {
            await dispatch(toggleErrorMark({ id: errObj._id, isMarked: nextMarked })).unwrap();
            setToast({
                message: nextMarked
                    ? "Error log marked & preserved from automatic cleanup."
                    : "Error log unmarked and eligible for retention cleanup.",
                type: "success",
            });
            if (markedFilter !== "all") {
                dispatch(fetchErrors(buildQueryParams()));
            }
        } catch (err) {
            setToast({
                message: typeof err === "string" ? err : "Failed to update preserve flag",
                type: "error",
            });
        }
    };

    const handleOpenCleanupModal = () => {
        if (!canManageErrors) return;
        const defaultDays = Number(storeRetentionDays) > 0 ? Number(storeRetentionDays) : 30;
        setCleanupRetentionDays(defaultDays);
        setIsCleanupOpen(true);
        dispatch(fetchErrorCleanupPreview({ retentionDays: defaultDays }));
    };

    const handleCloseCleanupModal = () => {
        if (cleanupExecuting) return;
        setIsCleanupOpen(false);
        dispatch(clearCleanupPreview());
    };

    const handleRetentionDaysChange = (rawDays) => {
        const parsed = Math.max(1, Math.min(365, Number(rawDays) || 30));
        setCleanupRetentionDays(parsed);
        dispatch(fetchErrorCleanupPreview({ retentionDays: parsed }));
    };

    const handleConfirmCleanup = async () => {
        if (!canManageErrors || cleanupExecuting) return;
        try {
            const res = await dispatch(
                executeErrorCleanup({ retentionDays: cleanupRetentionDays })
            ).unwrap();
            const deletedCount = Number(res?.deletedCount ?? res?.deleted ?? 0);
            const preservedAfter = Number(
                res?.preservedCount ?? res?.markedCount ?? markedCount ?? 0
            );
            setIsCleanupOpen(false);
            dispatch(clearCleanupPreview());
            setCurrentPage(1);
            dispatch(fetchErrors(buildQueryParams({ page: 1 })));
            setToast({
                message: `Cleanup complete: deleted ${deletedCount} old error log${deletedCount === 1 ? "" : "s"}, preserved ${preservedAfter} marked log${preservedAfter === 1 ? "" : "s"}.`,
                type: "success",
            });
        } catch (err) {
            setToast({
                message: typeof err === "string" ? err : "Failed to clean old error logs",
                type: "error",
            });
        }
    };

    const activeDetailError = useMemo(() => {
        const target = selectedError || (urlFilters.detailId ? currentError : null);
        if (!target) return null;
        if (currentError && currentError._id === target._id) return currentError;
        return list.find((item) => item._id === target._id) || target;
    }, [selectedError, urlFilters.detailId, currentError, list]);

    const previewCounts = useMemo(() => extractCleanupCounts(cleanupPreview), [cleanupPreview]);

    const handleCopyStack = (stackText) => {
        if (!stackText) return;
        navigator.clipboard.writeText(stackText);
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
    };

    const getSeverityBadge = (sev = "error") => {
        const s = sev.toLowerCase();
        if (s === "fatal") {
            return (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800/60">
                    FATAL
                </span>
            );
        }
        if (s === "warn" || s === "warning") {
            return (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                    WARN
                </span>
            );
        }
        if (s === "info") {
            return (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
                    INFO
                </span>
            );
        }
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                ERROR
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
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">Error Logs</h1>
                            <span className="text-xs px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 font-semibold border border-rose-200 dark:border-rose-800">
                                {total} Matching
                            </span>
                            <span className="text-xs px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-medium border border-gray-200 dark:border-gray-700">
                                Pending: {statusCounts.pending ?? 0}
                            </span>
                            <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-medium border border-amber-200 dark:border-amber-800">
                                In Progress: {statusCounts.in_progress ?? 0}
                            </span>
                            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium border border-emerald-200 dark:border-emerald-800">
                                Resolved: {statusCounts.resolved ?? 0}
                            </span>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Real-time diagnostic records, exception monitoring, and sanitized telemetry
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                        {canManageErrors && (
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
                                dispatch(fetchErrors(buildQueryParams()));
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
                            Mark critical errors to protect them from scheduled or manual retention cleanup.
                        </span>
                    </div>
                </div>

                {/* Feedback Alert */}
                {feedback && (
                    <div className="p-3 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 rounded-lg text-sm font-medium">
                        {feedback}
                    </div>
                )}

                {/* Filter and Control Bar */}
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4 shadow-2xs space-y-4">
                    {/* Top Row: Search and Status Tabs */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex-1 max-w-md">
                            <SearchInput
                                value={search}
                                onChange={handleSearchChange}
                                placeholder="Search by message, route, controller, or user email..."
                            />
                        </div>

                        {/* Status Tabs */}
                        <div className="flex items-center bg-gray-100 dark:bg-gray-700/60 p-1 rounded-lg self-start md:self-auto">
                            {STATUS_TABS.map((tab) => (
                                <button
                                    key={tab.value}
                                    type="button"
                                    onClick={() => handleStatusTabChange(tab.value)}
                                    className={`px-4 py-1.5 text-xs font-medium rounded-md transition cursor-pointer ${
                                        statusTab === tab.value
                                            ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 shadow-2xs"
                                            : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Bottom Row: Severity, Marked/Preserved, Dates, Sorting */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                        {/* Severity Dropdown */}
                        <div>
                            <label htmlFor="error-logs-severity" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Severity
                            </label>
                            <Dropdown
                                id="error-logs-severity"
                                value={severity}
                                onChange={handleSeverityChange}
                                options={SEVERITY_OPTIONS}
                                variant="form"
                            />
                        </div>

                        {/* Marked / Preserved Dropdown */}
                        <div>
                            <label htmlFor="error-logs-preservation" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Preservation
                            </label>
                            <Dropdown
                                id="error-logs-preservation"
                                value={markedFilter}
                                onChange={handleMarkedFilterChange}
                                options={MARKED_OPTIONS}
                                variant="form"
                            />
                        </div>

                        {/* Date From */}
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

                        {/* Date To */}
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

                        {/* Sort By Dropdown */}
                        <div>
                            <label htmlFor="error-logs-order" className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                                Order
                            </label>
                            <Dropdown
                                id="error-logs-order"
                                value={sortBy}
                                onChange={handleSortChange}
                                options={SORT_OPTIONS}
                                variant="form"
                            />
                        </div>
                    </div>
                </div>

                {/* Table / Error List */}
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xs overflow-hidden">
                    {loading && list.length === 0 ? (
                        <div className="p-12 text-center text-gray-500 dark:text-gray-400 text-sm">
                            Loading diagnostic logs...
                        </div>
                    ) : list.length === 0 ? (
                        <div className="p-12 text-center space-y-2">
                            <p className="text-gray-600 dark:text-gray-300 font-medium">No error logs match criteria</p>
                            <p className="text-xs text-gray-400 dark:text-gray-500">All systems operating within normal parameters.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead className="bg-gray-50/80 dark:bg-gray-900/60 border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 uppercase tracking-wider font-semibold">
                                    <tr>
                                        <th className="py-3.5 px-4">Timestamp</th>
                                        <th className="py-3.5 px-3">Severity</th>
                                        <th className="py-3.5 px-3">Status</th>
                                        <th className="py-3.5 px-4">Message / Source</th>
                                        <th className="py-3.5 px-3">Method & Code</th>
                                        <th className="py-3.5 px-4">User</th>
                                        <th className="py-3.5 px-4 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                    {list.map((err) => (
                                        <tr
                                            key={err._id}
                                            onClick={() => handleOpenDetail(err)}
                                            className={`hover:bg-gray-50/80 dark:hover:bg-gray-700/40 transition-colors ${
                                                canViewDetails ? "cursor-pointer" : ""
                                            }`}
                                        >
                                            {/* Timestamp */}
                                            <td className="py-3.5 px-4 text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                                <div>{formatDate(err.createdAt)}</div>
                                                <div className="text-[11px] text-gray-400 dark:text-gray-500">
                                                    {formatTime(err.createdAt)}
                                                </div>
                                            </td>

                                            {/* Severity */}
                                            <td className="py-3.5 px-3 whitespace-nowrap">
                                                {getSeverityBadge(err.severity)}
                                            </td>

                                            {/* 3-State Status */}
                                            <td className="py-3.5 px-3 whitespace-nowrap">
                                                {getStatusBadge(getNormalizedErrorStatus(err))}
                                            </td>

                                            {/* Message & Source */}
                                            <td className="py-3.5 px-4 max-w-xs sm:max-w-md">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                        {err.message}
                                                    </span>
                                                    {err.isMarked && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 shrink-0">
                                                            <BookmarkFillIcon size={10} />
                                                            Marked
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-gray-400 dark:text-gray-500 truncate mt-0.5">
                                                    {err.route || err.controller || err.service || "Internal Module"}
                                                </div>
                                            </td>

                                            {/* Method & Code */}
                                            <td className="py-3.5 px-3 whitespace-nowrap">
                                                <span className="font-mono text-xs font-bold text-gray-700 dark:text-gray-300">
                                                    {err.method || "APP"}
                                                </span>{" "}
                                                <span
                                                    className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                                                        (err.statusCode || 500) >= 500
                                                            ? "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"
                                                            : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                                                    }`}
                                                >
                                                    {err.statusCode || 500}
                                                </span>
                                            </td>

                                            {/* User */}
                                            <td className="py-3.5 px-4 text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                                {err.user?.email ? (
                                                    <span className="text-gray-900 dark:text-gray-100 font-medium">
                                                        {err.user.email}
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-400 dark:text-gray-500 italic">Guest / System</span>
                                                )}
                                            </td>

                                            {/* Action Buttons */}
                                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                                <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                                                    {canManageErrors && (
                                                        <Tooltip
                                                            content={err.isMarked ? "Unmark (allow cleanup)" : "Preserve from cleanup"}
                                                            variant="admin"
                                                            placement="top"
                                                        >
                                                            <button
                                                                type="button"
                                                                disabled={Boolean(markingIds?.[err._id])}
                                                                onClick={(e) => handleToggleMark(err, e)}
                                                                aria-label={err.isMarked ? "Unmark (allow cleanup)" : "Preserve from cleanup"}
                                                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md transition font-medium cursor-pointer border disabled:opacity-50 ${
                                                                    err.isMarked
                                                                        ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                                                                        : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 hover:text-amber-700 dark:hover:text-amber-300 hover:border-amber-300 dark:hover:border-amber-700"
                                                                }`}
                                                            >
                                                                {err.isMarked ? <BookmarkFillIcon size={12} /> : <BookmarkIcon size={12} />}
                                                                {err.isMarked ? "Marked" : "Preserve"}
                                                            </button>
                                                        </Tooltip>
                                                    )}
                                                    {canViewDetails && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenDetail(err)}
                                                            className="px-2.5 py-1 text-xs text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-md transition font-medium cursor-pointer"
                                                        >
                                                            View
                                                        </button>
                                                    )}
                                                    {canManageErrors && (
                                                        <div className="w-36 text-left">
                                                            <Select
                                                                value={getNormalizedErrorStatus(err)}
                                                                disabled={resolvingId === err._id}
                                                                onChange={(val) => {
                                                                    if (val !== getNormalizedErrorStatus(err)) {
                                                                        handleStatusChange(err._id, val);
                                                                    }
                                                                }}
                                                                options={ERROR_STATUS_OPTIONS}
                                                                variant="admin"
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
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
                    itemLabel="errors"
                    limitOptions={PAGE_LIMIT_OPTIONS}
                    onPageChange={handlePageChange}
                    onLimitChange={handleLimitChange}
                />

                {/* Details View Modal */}
                {activeDetailError && (
                    <Modal
                        isOpen={Boolean(activeDetailError)}
                        onClose={handleCloseDetail}
                        title={`Error Log: ${activeDetailError._id}`}
                        maxWidth="max-w-3xl"
                    >
                        <div className="space-y-6 text-xs text-gray-700 dark:text-gray-300">
                            {/* Top Badges */}
                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-gray-50 dark:bg-gray-900/60 rounded-xl border border-gray-200 dark:border-gray-700">
                                <div className="flex flex-wrap items-center gap-2">
                                    {getSeverityBadge(activeDetailError.severity)}
                                    {activeDetailError.isMarked && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                            <BookmarkFillIcon size={11} />
                                            Preserved
                                        </span>
                                    )}
                                    <span className="font-mono font-bold text-gray-800 dark:text-gray-200">
                                        HTTP {activeDetailError.statusCode || 500}
                                    </span>
                                    <span className="text-gray-400">•</span>
                                    <span className="font-mono text-gray-600 dark:text-gray-300">
                                        {activeDetailError.method || "APP"} {activeDetailError.route}
                                    </span>
                                </div>
                                <div className="text-gray-500 dark:text-gray-400">
                                    {formatDateTime(activeDetailError.createdAt)}
                                </div>
                            </div>

                            {/* Error Message */}
                            <div>
                                <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm mb-1">Message</h4>
                                <div className="p-3 bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-lg text-rose-900 dark:text-rose-200 font-mono text-xs break-all">
                                    {activeDetailError.message}
                                </div>
                            </div>

                            {/* Stack Trace */}
                            {activeDetailError.stack && (
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm">Stack Trace</h4>
                                        <button
                                            type="button"
                                            onClick={() => handleCopyStack(activeDetailError.stack)}
                                            className="text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 text-[11px] font-medium cursor-pointer"
                                        >
                                            {copySuccess ? "Copied!" : "Copy Trace"}
                                        </button>
                                    </div>
                                    <pre className="p-3 bg-gray-900 dark:bg-gray-950 text-gray-100 rounded-lg overflow-x-auto text-[11px] font-mono leading-relaxed max-h-60">
                                        {activeDetailError.stack}
                                    </pre>
                                </div>
                            )}

                            {/* Context & Request Metadata */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="p-3 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-lg space-y-2">
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100">User / Identity</h4>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Email:</span>{" "}
                                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                                            {activeDetailError.user?.email || "Guest"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Role:</span>{" "}
                                        <span className="capitalize text-gray-900 dark:text-gray-100">
                                            {activeDetailError.user?.role || "Unauthenticated"}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">User ID:</span>{" "}
                                        <span className="font-mono text-[11px] text-gray-900 dark:text-gray-100">
                                            {activeDetailError.user?.id || "N/A"}
                                        </span>
                                    </div>
                                </div>

                                <div className="p-3 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-lg space-y-2">
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100">Module & Resolution</h4>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Controller:</span>{" "}
                                        <span className="text-gray-900 dark:text-gray-100">{activeDetailError.controller || "N/A"}</span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Service:</span>{" "}
                                        <span className="text-gray-900 dark:text-gray-100">{activeDetailError.service || "N/A"}</span>
                                    </div>
                                    <div>
                                        <span className="text-gray-500 dark:text-gray-400">Environment:</span>{" "}
                                        <span className="font-mono capitalize text-gray-900 dark:text-gray-100">
                                            {activeDetailError.environment || "production"}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-gray-500 dark:text-gray-400">Status:</span>
                                        {getStatusBadge(getNormalizedErrorStatus(activeDetailError))}
                                        {getNormalizedErrorStatus(activeDetailError) === "resolved" && activeDetailError.resolvedAt && (
                                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                                by {activeDetailError.resolvedBy?.email || "Admin"} on{" "}
                                                {formatDate(activeDetailError.resolvedAt)}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Sanitized Request Context */}
                            {activeDetailError.request && (
                                <div>
                                    <h4 className="font-bold text-gray-900 dark:text-gray-100 text-sm mb-1">
                                        Sanitized Request Payload
                                    </h4>
                                    <pre className="p-3 bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200 rounded-lg overflow-x-auto text-[11px] font-mono max-h-48">
                                        {JSON.stringify(activeDetailError.request, null, 2)}
                                    </pre>
                                </div>
                            )}

                            {/* Modal Footer Actions */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    {canManageErrors && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={Boolean(markingIds?.[activeDetailError._id])}
                                                onClick={() => handleToggleMark(activeDetailError)}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition font-semibold cursor-pointer border disabled:opacity-50 ${
                                                    activeDetailError.isMarked
                                                        ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800 hover:bg-teal-100"
                                                        : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100"
                                                }`}
                                            >
                                                {activeDetailError.isMarked ? (
                                                    <BookmarkFillIcon size={13} />
                                                ) : (
                                                    <BookmarkIcon size={13} />
                                                )}
                                                {activeDetailError.isMarked ? "Marked (Preserved)" : "Preserve Log"}
                                            </button>

                                            <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                                                Status:
                                            </span>
                                            <div className="w-40">
                                                <Select
                                                    value={getNormalizedErrorStatus(activeDetailError)}
                                                    disabled={resolvingId === activeDetailError._id}
                                                    onChange={(val) => {
                                                        if (val !== getNormalizedErrorStatus(activeDetailError)) {
                                                            handleStatusChange(activeDetailError._id, val);
                                                        }
                                                    }}
                                                    options={ERROR_STATUS_OPTIONS}
                                                    variant="admin"
                                                />
                                            </div>
                                        </>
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

                {/* Admin Confirmation Modal: Clean Old Error Logs */}
                <Modal
                    isOpen={isCleanupOpen}
                    onClose={handleCloseCleanupModal}
                    title="Clean Old Error Logs"
                    subtitle="Review deletion and preservation counts before permanently removing old logs."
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
                                            Unmarked logs older than {cleanupRetentionDays} days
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
                                            Marked (preserved) error logs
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
