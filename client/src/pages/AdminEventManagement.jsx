import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import DataManagementLayout from "../layouts/DataManagementLayout";
import AdminShell from "../layouts/AdminShell";
import BulkActionBar from "../components/BulkActionBar";
import Pagination from "../components/Pagination";
import {
    CalendarOutlineIcon,
    ConfirmedIcon,
    PendingIcon,
    CancelledIcon,
    CategoriesIcon,
    LocationIcon,
    TimeIcon,
    ViewIcon,
    GlobeIcon,
} from "../components/Icon";
import StatCard from "../components/StatCard";
import { SkeletonTable } from "../ui/Skeleton";
import { Checkbox, ConfirmDialog, Modal, Textarea } from "../ui";
import AdminCategoriesModal from "../components/admin/AdminCategoriesModal";
import {
    fetchAllEvents,
    approveAdminEvent,
    rejectAdminEvent,
    bulkModerateEvents,
} from "../store/admin/adminEventsSlice";
import { fetchCategories, reviewCategoryScope } from "../store/category/categorySlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";
import { usePreferences } from "../hooks/usePreferences";
import { useDataFilters } from "../hooks/useDataFilters";
import { buildEventDetailUrl } from "../utils/routeUtils";
import { formatMoney } from "../utils/currency";
import { resolveMediaUrl } from "../utils/mediaUrl";

function getEventLocationInfo(ev) {
    const mode = ev?.location?.mode || "physical";
    const modeLabel = mode === "online" ? "Online" : mode === "hybrid" ? "Hybrid" : "Physical";
    const vs = ev?.location?.physical?.venueSnapshot;
    const cityOrVenue = vs?.city || vs?.name || ev?.locationName || "";
    const platform = ev?.location?.online?.platform || "Online Stream";

    let subtitle = "";
    if (mode === "online") {
        subtitle = platform;
    } else if (mode === "hybrid") {
        subtitle = [cityOrVenue, platform].filter(Boolean).join(" • ") || "Venue + Stream";
    } else {
        subtitle = cityOrVenue || "Venue TBA";
    }

    return { mode, modeLabel, subtitle, vs, online: ev?.location?.online };
}

function getTicketPriceRange(ev, targetCurrency, locale) {
    const tickets = Array.isArray(ev?.tickets) ? ev.tickets : [];
    if (tickets.length === 0) return "Free";

    const prices = tickets.map((t) => Number(t.price || 0));
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const eventCurrency =
        ev?.originalCurrency ||
        ev?.currency ||
        tickets[0]?.originalCurrency ||
        tickets[0]?.currency ||
        "INR";
    const lockedRates = ev?.currencyRateMode === "fixed" ? ev?.lockedExchangeRates : null;

    const fmt = (amt) =>
        formatMoney({
            amount: amt,
            fromCurrency: eventCurrency,
            toCurrency: targetCurrency,
            locale,
            lockedRates,
        });

    if (max === 0) return "Free";
    if (min === max) return fmt(min);
    if (min === 0) return `Free – ${fmt(max)}`;
    return `${fmt(min)} – ${fmt(max)}`;
}

function getOrganizerDisplay(ev) {
    const o = ev?.organizer;
    if (o && typeof o === "object") {
        const fullName = `${o.profile?.firstName || ""} ${o.profile?.lastName || ""}`.trim();
        return {
            name: fullName || o.email || ev?.organizerSnapshot?.name || "Organizer",
            email: o.email || "",
        };
    }
    return {
        name: ev?.organizerSnapshot?.name || "Organizer",
        email: "",
    };
}

export default function AdminEventManagement() {
    usePageTitle("Event Management");
    const dispatch = useDispatch();
    const { formatDate, currency, language } = usePreferences();

    const currentUser = useSelector((state) => state.auth.user);
    const canApproveEvents = hasPermission(currentUser, "events_approve");
    const canManageCategories = hasPermission(currentUser, "categories_manage");

    const {
        events = [],
        pagination = { total: 0, page: 1, pageCount: 1, limit: 10 },
        stats: eventStats = { total: 0, pending: 0, approved: 0, rejected: 0 },
        categoriesList = [],
        organizersList = [],
        loading,
        error,
    } = useSelector((state) => state.adminEvents || {});
    const { categories: reduxCategories = [] } = useSelector((state) => state.categories || {});

    /* ---------------- SHARED DATA FILTERS + BULK SELECTION ---------------- */
    const {
        search,
        debouncedSearch,
        filter: categoryFilter,
        sortBy,
        status: statusTab,
        page,
        limit,
        selectedIds,
        selectedCount,
        setSearch,
        setFilter: setCategoryFilter,
        setSortBy,
        setStatus: setStatusTab,
        setPage,
        setLimit,
        isSelected,
        toggleSelect,
        toggleSelectAll,
        areAllSelected,
        clearSelection,
        resetFilters,
    } = useDataFilters({
        initialStatus: "pending",
        initialSort: "date",
        initialLimit: 10,
    });

    const [organizerFilter, setOrganizerFilter] = useState("");
    const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
    const [previewEvent, setPreviewEvent] = useState(null);
    const [brokenImages, setBrokenImages] = useState({});

    /* ---------------- MODALS & BULK STATE ---------------- */
    const [rejectEventId, setRejectEventId] = useState(null);
    const [bulkRejectOpen, setBulkRejectOpen] = useState(false);
    const [rejectReason, setRejectReason] = useState("");
    const [bulkLoading, setBulkLoading] = useState(false);

    /* ---------------- FETCH EVENTS (SERVER-SIDE FILTERING & PAGINATION) ---------------- */
    const buildQuery = () => ({
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        category: categoryFilter || undefined,
        organizer: organizerFilter || undefined,
        status: statusTab || undefined,
        sortBy,
    });

    useEffect(() => {
        dispatch(fetchCategories({ all: true }));
    }, [dispatch]);

    useEffect(() => {
        dispatch(fetchAllEvents(buildQuery()));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatch, page, limit, debouncedSearch, categoryFilter, organizerFilter, statusTab, sortBy]);

    /* ---------------- ACTIONS ---------------- */
    const handleApprove = async (id) => {
        await dispatch(approveAdminEvent(id));
        if (previewEvent?._id === id) setPreviewEvent(null);
        dispatch(fetchAllEvents(buildQuery()));
    };

    const handleReject = async () => {
        if (!rejectEventId) return;
        await dispatch(
            rejectAdminEvent({
                eventId: rejectEventId,
                reason: rejectReason || "Event does not meet platform guidelines.",
            })
        );
        if (previewEvent?._id === rejectEventId) setPreviewEvent(null);
        setRejectEventId(null);
        setRejectReason("");
        dispatch(fetchAllEvents(buildQuery()));
    };

    const handleBulkModerate = async (action, reason = "") => {
        if (selectedCount === 0) return;
        setBulkLoading(true);
        try {
            await dispatch(
                bulkModerateEvents({
                    eventIds: selectedIds,
                    action,
                    reason,
                })
            ).unwrap();
            clearSelection();
            setBulkRejectOpen(false);
            setRejectReason("");
            dispatch(fetchAllEvents(buildQuery()));
        } finally {
            setBulkLoading(false);
        }
    };

    const handleReviewCustomCategory = async (categoryId, decision, scope = "event") => {
        await dispatch(reviewCategoryScope({ categoryId, decision, scope }));
        dispatch(fetchAllEvents(buildQuery()));
    };

    const mergedCategoriesMap = new Map();
    [...categoriesList, ...reduxCategories].forEach((cat) => {
        const idStr = cat?._id ? String(cat._id) : "";
        if (idStr && cat?.name && !mergedCategoriesMap.has(idStr)) {
            mergedCategoriesMap.set(idStr, {
                label: cat.approvalStatus === "pending" ? `${cat.name} (Proposed)` : cat.name,
                value: idStr,
            });
        }
    });
    const categoryFilterOptions = [
        { label: "All Categories", value: "" },
        ...Array.from(mergedCategoriesMap.values()),
    ];

    const mergedOrganizersMap = new Map();
    organizersList.forEach((org) => {
        const idStr = org?._id ? String(org._id) : "";
        if (idStr && !mergedOrganizersMap.has(idStr)) {
            mergedOrganizersMap.set(idStr, {
                label: org.label || org.businessName || org.name || org.email || "Organizer",
                value: idStr,
            });
        }
    });
    events.forEach((ev) => {
        const o = ev.organizer;
        if (o && typeof o === "object" && o._id) {
            const idStr = String(o._id);
            if (!mergedOrganizersMap.has(idStr)) {
                const name = `${o.profile?.firstName || ""} ${o.profile?.lastName || ""}`.trim();
                mergedOrganizersMap.set(idStr, {
                    label: name || o.email || "Organizer",
                    value: idStr,
                });
            }
        }
    });
    const organizerFilterOptions = [
        { label: "All Organizers", value: "" },
        ...Array.from(mergedOrganizersMap.values()),
    ];

    const pendingCategoriesCount = reduxCategories.filter((c) => c.approvalStatus === "pending").length;
    const hasActiveFilters = Boolean(search || categoryFilter || organizerFilter || sortBy !== "date" || statusTab !== "pending");
    const handleResetAllFilters = () => {
        resetFilters();
        setOrganizerFilter("");
    };

    const statusBadgeStyles = {
        pending: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
        approved: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
        rejected: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
    };

    const modeBadgeStyles = {
        physical: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
        online: "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
        hybrid: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
    };

    /* ---------------- STATES ---------------- */
    if (error) {
        return (
            <AdminShell>
                <div className="p-8 text-center text-red-600 dark:text-red-400">
                    {error}
                </div>
            </AdminShell>
        );
    }

    const previewLocation = previewEvent ? getEventLocationInfo(previewEvent) : null;
    const previewOrganizer = previewEvent ? getOrganizerDisplay(previewEvent) : null;
    const previewBannerUrl = previewEvent
        ? resolveMediaUrl(previewEvent.images?.cover?.url || previewEvent.images?.card?.url)
        : "";

    return (
        <DataManagementLayout
            adminShell
            adminCounts={{
                pendingEvents: eventStats.pending,
                pendingCategories: pendingCategoriesCount,
            }}
            onOpenCategories={canManageCategories ? () => setCategoriesModalOpen(true) : null}
            title="Event Management"
            description="Review, preview, approve, and manage all platform events"
            actions={
                canManageCategories ? (
                    <button
                        type="button"
                        onClick={() => setCategoriesModalOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium transition shadow-xs cursor-pointer"
                    >
                        <CategoriesIcon size={16} />
                        Manage Categories
                        {pendingCategoriesCount > 0 && (
                            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-400 text-gray-900">
                                {pendingCategoriesCount}
                            </span>
                        )}
                    </button>
                ) : null
            }
            stats={
                <>
                    <StatCard
                        icon={<CalendarOutlineIcon />}
                        label="Total Events"
                        value={eventStats.total}
                        color="blue"
                    />
                    <StatCard
                        icon={<PendingIcon />}
                        label="Pending"
                        value={eventStats.pending}
                        color="yellow"
                    />
                    <StatCard
                        icon={<ConfirmedIcon />}
                        label="Approved"
                        value={eventStats.approved}
                        color="green"
                    />
                    <StatCard
                        icon={<CancelledIcon />}
                        label="Rejected"
                        value={eventStats.rejected}
                        color="red"
                    />
                </>
            }
            filterProps={{
                searchValue: search,
                onSearchChange: setSearch,

                filterValue: categoryFilter,
                onFilterChange: setCategoryFilter,
                filterOptions: categoryFilterOptions,
                filterPlaceholder: "All Categories",

                secondaryFilterValue: organizerFilter,
                onSecondaryFilterChange: (val) => {
                    setOrganizerFilter(val ?? "");
                    setPage(1);
                    clearSelection();
                },
                secondaryFilterOptions: organizerFilterOptions,
                secondaryFilterPlaceholder: "All Organizers",

                sortValue: sortBy,
                onSortChange: setSortBy,
                sortOptions: [
                    { label: "Date", value: "date" },
                    { label: "Bookings", value: "bookings" },
                    { label: "Revenue", value: "revenue" },
                ],

                statusValue: statusTab,
                onStatusChange: setStatusTab,
                statusTabs: [
                    { label: "Pending", value: "pending" },
                    { label: "Approved", value: "approved" },
                    { label: "Rejected", value: "rejected" },
                ],

                onReset: handleResetAllFilters,
                hasActiveFilters,
            }}
            bulkBar={
                canApproveEvents ? (
                    <BulkActionBar
                        totalVisible={events.length}
                        selectedCount={selectedCount}
                        allSelected={areAllSelected(events)}
                        onToggleSelectAll={() => toggleSelectAll(events)}
                        onClearSelection={clearSelection}
                        selectAllLabel="Select all events on page"
                        actions={[
                            ...(statusTab !== "approved"
                                ? [
                                      {
                                          label: "Approve Selected",
                                          variant: "primary",
                                          loading: bulkLoading,
                                          onClick: () => handleBulkModerate("approve"),
                                      },
                                  ]
                                : []),
                            ...(statusTab !== "rejected"
                                ? [
                                      {
                                          label: "Reject Selected",
                                          variant: "danger",
                                          disabled: bulkLoading,
                                          onClick: () => setBulkRejectOpen(true),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                ) : null
            }
            pagination={
                <Pagination
                    page={pagination.page}
                    totalPages={pagination.pageCount}
                    total={pagination.total}
                    limit={limit}
                    itemLabel="events"
                    onPageChange={setPage}
                    onLimitChange={setLimit}
                />
            }
        >
            {loading && <SkeletonTable rows={6} />}

            {!loading && events.length === 0 && (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-12 text-center text-gray-500 dark:text-gray-400">
                    No events found matching your criteria.
                </div>
            )}

            {!loading && events.length > 0 && (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto max-h-[72vh] overflow-y-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                <tr>
                                    {canApproveEvents && (
                                        <th className="py-3 pl-3 pr-1.5 w-8">
                                            <Checkbox
                                                checked={areAllSelected(events)}
                                                onChange={() => toggleSelectAll(events)}
                                                accent="purple"
                                                aria-label="Select all events on page"
                                            />
                                        </th>
                                    )}
                                    <th className="py-3 px-3">Event</th>
                                    <th className="py-3 px-2.5 whitespace-nowrap">Location</th>
                                    <th className="py-3 px-2.5 whitespace-nowrap">Price Range</th>
                                    <th className="py-3 px-2.5 whitespace-nowrap">Organizer</th>
                                    <th className="py-3 px-2.5 whitespace-nowrap">Sales</th>
                                    <th className="py-3 px-2.5 whitespace-nowrap">Status</th>
                                    <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60 text-sm">
                                {events.map((e) => {
                                    const revenue = (e.tickets || []).reduce(
                                        (sum, t) => sum + Number(t.price || 0) * Number(t.sold || 0),
                                        0
                                    );
                                    const thumbUrl = resolveMediaUrl(
                                        e.images?.card?.url || e.images?.cover?.url
                                    );
                                    const showThumb = Boolean(thumbUrl) && !brokenImages[thumbUrl];
                                    const locInfo = getEventLocationInfo(e);
                                    const priceRange = getTicketPriceRange(e, currency, language);
                                    const organizer = getOrganizerDisplay(e);
                                    const pendingCats =
                                        canManageCategories && Array.isArray(e.categories)
                                            ? e.categories.filter(
                                                  (c) => typeof c === "object" && c?.approvalStatus === "pending"
                                              )
                                            : [];
                                    const rejectionNote = e.rejectionReason || e.rejectionMessage;

                                    return (
                                        <tr
                                            key={e._id}
                                            className={`transition-colors ${
                                                isSelected(e._id)
                                                    ? "bg-purple-50/40 dark:bg-purple-950/20"
                                                    : "hover:bg-gray-50/80 dark:hover:bg-gray-700/30"
                                            }`}
                                        >
                                            {canApproveEvents && (
                                                <td className="py-3 pl-3 pr-1.5 align-top">
                                                    <div className="pt-1">
                                                        <Checkbox
                                                            checked={isSelected(e._id)}
                                                            onChange={() => toggleSelect(e._id)}
                                                            accent="purple"
                                                            aria-label={`Select ${e.title}`}
                                                        />
                                                    </div>
                                                </td>
                                            )}

                                            {/* Event Thumbnail + Title + Date + Pending Custom Categories */}
                                            <td className="py-3 px-3 align-top">
                                                <div className="flex items-start gap-2.5 max-w-[180px] xl:max-w-[210px]">
                                                    {showThumb ? (
                                                        <img
                                                            src={thumbUrl}
                                                            alt={e.title}
                                                            onError={() =>
                                                                setBrokenImages((prev) => ({
                                                                    ...prev,
                                                                    [e._id]: true,
                                                                }))
                                                            }
                                                            className="w-10 h-10 rounded-lg object-cover shrink-0 border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-700"
                                                        />
                                                    ) : (
                                                        <div className="w-10 h-10 rounded-lg shrink-0 bg-purple-50 dark:bg-purple-950/40 border border-purple-200/70 dark:border-purple-800/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                                                            <CalendarOutlineIcon size={18} />
                                                        </div>
                                                    )}

                                                    <div className="min-w-0 flex-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewEvent(e)}
                                                            className="block w-full text-left font-semibold text-gray-900 dark:text-gray-100 hover:text-purple-600 dark:hover:text-purple-400 transition truncate cursor-pointer"
                                                        >
                                                            {e.title}
                                                        </button>
                                                        <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                                                            <span className="truncate">{formatDate(e.date)}</span>
                                                            {e.startTime && (
                                                                <>
                                                                    <span className="shrink-0">•</span>
                                                                    <span className="shrink-0">{e.startTime}</span>
                                                                </>
                                                            )}
                                                        </div>

                                                        {pendingCats.length > 0 && (
                                                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                                                {pendingCats.map((c) => (
                                                                    <div
                                                                        key={c._id}
                                                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] max-w-full"
                                                                    >
                                                                        <span className="font-semibold text-amber-800 dark:text-amber-200 truncate max-w-[96px]">
                                                                            New: {c.name}
                                                                        </span>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleReviewCustomCategory(c._id, "approve_global")}
                                                                            className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer shrink-0"
                                                                        >
                                                                            Global
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleReviewCustomCategory(c._id, "keep_scoped", c.scope || "event")}
                                                                            className="px-1.5 py-0.5 rounded bg-gray-600 hover:bg-gray-700 text-white font-medium cursor-pointer shrink-0"
                                                                        >
                                                                            Private
                                                                        </button>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Location Mode + City / Platform */}
                                            <td className="py-3 px-2.5 align-top">
                                                <div className="flex flex-col items-start gap-1">
                                                    <span
                                                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                                                            modeBadgeStyles[locInfo.mode] || modeBadgeStyles.physical
                                                        }`}
                                                    >
                                                        {locInfo.modeLabel}
                                                    </span>
                                                    <span className="text-xs text-gray-600 dark:text-gray-400 max-w-[96px] truncate">
                                                        {locInfo.subtitle}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Ticket Price Range */}
                                            <td className="py-3 px-2.5 align-top whitespace-nowrap">
                                                <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                                                    {priceRange}
                                                </span>
                                                <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">
                                                    {(e.tickets || []).length} tier{(e.tickets || []).length === 1 ? "" : "s"}
                                                </p>
                                            </td>

                                            {/* Organizer */}
                                            <td className="py-3 px-2.5 align-top">
                                                <div className="max-w-[140px]">
                                                    <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                                                        {organizer.name}
                                                    </p>
                                                    {organizer.email && (
                                                        <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
                                                            {organizer.email}
                                                        </p>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Bookings & Revenue */}
                                            <td className="py-3 px-2.5 align-top whitespace-nowrap">
                                                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                                                    {e.bookingsCount || 0} booked
                                                </p>
                                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                                                    {formatMoney({
                                                        amount: revenue,
                                                        fromCurrency: e.originalCurrency || e.currency || "INR",
                                                        toCurrency: currency,
                                                        locale: language,
                                                        allowZero: true,
                                                    })}
                                                </p>
                                            </td>

                                            {/* Status */}
                                            <td className="py-3 px-2.5 align-top">
                                                <span
                                                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${
                                                        statusBadgeStyles[e.approvalStatus] || statusBadgeStyles.pending
                                                    }`}
                                                >
                                                    {e.approvalStatus}
                                                </span>
                                                {rejectionNote && e.approvalStatus === "rejected" && (
                                                    <p
                                                        data-tooltip={rejectionNote}
                                                        data-tooltip-variant="admin"
                                                        aria-label={rejectionNote}
                                                        className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 max-w-[96px] truncate"
                                                    >
                                                        {rejectionNote}
                                                    </p>
                                                )}
                                            </td>

                                            {/* Crisp Compact Actions */}
                                            <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewEvent(e)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition cursor-pointer"
                                                    >
                                                        <ViewIcon size={13} />
                                                        <span>Preview</span>
                                                    </button>

                                                    {canApproveEvents && e.approvalStatus === "pending" && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleApprove(e._id)}
                                                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition cursor-pointer"
                                                            >
                                                                Approve
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRejectEventId(e._id)}
                                                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition cursor-pointer"
                                                            >
                                                                Reject
                                                            </button>
                                                        </>
                                                    )}

                                                    <a
                                                        href={buildEventDetailUrl(e)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-lg text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition"
                                                    >
                                                        View
                                                    </a>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Quick Preview Modal */}
            <Modal
                isOpen={Boolean(previewEvent)}
                onClose={() => setPreviewEvent(null)}
                title={previewEvent?.title || "Event Preview"}
                subtitle={
                    previewEvent && previewOrganizer
                        ? `Submitted by ${previewOrganizer.name}${previewOrganizer.email ? ` (${previewOrganizer.email})` : ""}`
                        : ""
                }
                maxWidth="max-w-2xl"
                footer={
                    previewEvent && (
                        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                            <a
                                href={buildEventDetailUrl(previewEvent)}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                            >
                                Open Public Page →
                            </a>
                            <div className="flex items-center gap-2 ml-auto">
                                <button
                                    type="button"
                                    onClick={() => setPreviewEvent(null)}
                                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer"
                                >
                                    Close
                                </button>
                                {canApproveEvents && previewEvent.approvalStatus === "pending" && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const id = previewEvent._id;
                                                setPreviewEvent(null);
                                                setRejectEventId(id);
                                            }}
                                            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition cursor-pointer"
                                        >
                                            Reject
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleApprove(previewEvent._id)}
                                            className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer"
                                        >
                                            Approve Event
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    )
                }
            >
                {previewEvent && previewLocation && (
                    <div className="space-y-5 text-sm">
                        {previewBannerUrl && !brokenImages[previewBannerUrl] && (
                            <img
                                src={previewBannerUrl}
                                alt={previewEvent.title}
                                onError={() =>
                                    setBrokenImages((prev) => ({
                                        ...prev,
                                        [previewBannerUrl]: true,
                                    }))
                                }
                                className="w-full h-44 sm:h-52 object-cover rounded-xl border border-gray-200 dark:border-gray-700"
                            />
                        )}

                        {/* Badges row */}
                        <div className="flex flex-wrap items-center gap-2">
                            <span
                                className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold capitalize ${
                                    statusBadgeStyles[previewEvent.approvalStatus] || statusBadgeStyles.pending
                                }`}
                            >
                                {previewEvent.approvalStatus}
                            </span>
                            <span
                                className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                                    modeBadgeStyles[previewLocation.mode] || modeBadgeStyles.physical
                                }`}
                            >
                                {previewLocation.modeLabel}
                            </span>
                            {(previewEvent.categories || []).map((cat, idx) => {
                                const name = typeof cat === "object" ? cat?.name : cat;
                                if (!name) return null;
                                return (
                                    <span
                                        key={cat?._id || idx}
                                        className="px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-medium"
                                    >
                                        {name}
                                    </span>
                                );
                            })}
                        </div>

                        {(previewEvent.rejectionReason || previewEvent.rejectionMessage) && (
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
                                <strong>Rejection Reason:</strong>{" "}
                                {previewEvent.rejectionReason || previewEvent.rejectionMessage}
                            </div>
                        )}

                        {/* Schedule & Venue Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 space-y-1.5">
                                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                    <TimeIcon size={14} />
                                    <span>Schedule</span>
                                </div>
                                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                    {formatDate(previewEvent.date)}
                                    {previewEvent.endDate && previewEvent.endDate !== previewEvent.date
                                        ? ` – ${formatDate(previewEvent.endDate)}`
                                        : ""}
                                </p>
                                {(previewEvent.startTime || previewEvent.endTime) && (
                                    <p className="text-xs text-gray-600 dark:text-gray-300">
                                        {previewEvent.startTime || "TBA"}
                                        {previewEvent.endTime ? ` – ${previewEvent.endTime}` : ""}
                                        {previewEvent.timezone ? ` (${previewEvent.timezone})` : ""}
                                    </p>
                                )}
                            </div>

                            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 space-y-1.5">
                                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                    {previewLocation.mode === "online" ? (
                                        <GlobeIcon size={14} />
                                    ) : (
                                        <LocationIcon size={14} />
                                    )}
                                    <span>Venue &amp; Access</span>
                                </div>
                                {previewLocation.vs && (
                                    <div>
                                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                            {previewLocation.vs.name}
                                        </p>
                                        <p className="text-xs text-gray-600 dark:text-gray-300">
                                            {[
                                                previewLocation.vs.address,
                                                previewLocation.vs.city,
                                                previewLocation.vs.state,
                                                previewLocation.vs.country,
                                            ]
                                                .filter(Boolean)
                                                .join(", ")}
                                        </p>
                                    </div>
                                )}
                                {previewLocation.online && (previewLocation.mode === "online" || previewLocation.mode === "hybrid") && (
                                    <p className="text-xs text-teal-700 dark:text-teal-300">
                                        Online: {previewLocation.online.platform || "Stream"}
                                        {previewLocation.online.joinUrl ? " (Join URL configured)" : ""}
                                    </p>
                                )}
                                {!previewLocation.vs && previewLocation.mode === "physical" && (
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {previewEvent.locationName || "Venue not specified"}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Description */}
                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                                Description
                            </h4>
                            <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed bg-gray-50/70 dark:bg-gray-900/40 p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 max-h-44 overflow-y-auto">
                                {previewEvent.description || "No description provided."}
                            </p>
                        </div>

                        {/* Ticket Tiers */}
                        <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                                Ticket Tiers ({(previewEvent.tickets || []).length})
                            </h4>
                            {(previewEvent.tickets || []).length === 0 ? (
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    No ticket tiers configured (Free entry).
                                </p>
                            ) : (
                                <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-gray-50 dark:bg-gray-900/60 border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400">
                                            <tr>
                                                <th className="py-2 px-3 font-semibold">Tier</th>
                                                <th className="py-2 px-3 font-semibold">Price</th>
                                                <th className="py-2 px-3 font-semibold text-right">Sold / Capacity</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                            {previewEvent.tickets.map((t, idx) => {
                                                const tCurr =
                                                    t.originalCurrency ||
                                                    t.currency ||
                                                    previewEvent.originalCurrency ||
                                                    previewEvent.currency ||
                                                    "INR";
                                                const locked =
                                                    previewEvent.currencyRateMode === "fixed"
                                                        ? previewEvent.lockedExchangeRates
                                                        : null;
                                                return (
                                                    <tr key={`${t.name}-${idx}`}>
                                                        <td className="py-2 px-3 font-medium text-gray-900 dark:text-gray-100">
                                                            {t.name}
                                                        </td>
                                                        <td className="py-2 px-3 font-semibold text-gray-800 dark:text-gray-200">
                                                            {Number(t.price || 0) === 0
                                                                ? "Free"
                                                                : formatMoney({
                                                                      amount: t.price,
                                                                      fromCurrency: tCurr,
                                                                      toCurrency: currency,
                                                                      locale: language,
                                                                      lockedRates: locked,
                                                                  })}
                                                        </td>
                                                        <td className="py-2 px-3 text-right text-gray-600 dark:text-gray-300">
                                                            {t.sold || 0} / {t.quantity || 0}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Reject Modal */}
            <ConfirmDialog
                isOpen={Boolean(rejectEventId)}
                title="Reject Event?"
                message="Please provide a reason for rejecting this event. The organizer will be notified."
                variant="danger"
                confirmText="Confirm Rejection"
                cancelText="Cancel"
                onConfirm={handleReject}
                onCancel={() => {
                    setRejectEventId(null);
                    setRejectReason("");
                }}
            >
                <Textarea
                    rows={3}
                    value={rejectReason}
                    onChange={(val) => setRejectReason(val)}
                    placeholder="Enter rejection reason..."
                />
            </ConfirmDialog>

            {/* Bulk Reject Modal */}
            <ConfirmDialog
                isOpen={bulkRejectOpen}
                title={`Reject ${selectedCount} Selected Event(s)?`}
                message="Please provide a rejection reason to notify affected organizers."
                variant="danger"
                confirmText="Reject Selected"
                cancelText="Cancel"
                loading={bulkLoading}
                onConfirm={() =>
                    handleBulkModerate(
                        "reject",
                        rejectReason || "Event does not meet platform guidelines."
                    )
                }
                onCancel={() => {
                    setBulkRejectOpen(false);
                    setRejectReason("");
                }}
            >
                <Textarea
                    rows={3}
                    value={rejectReason}
                    onChange={(val) => setRejectReason(val)}
                    placeholder="Enter rejection reason..."
                />
            </ConfirmDialog>

            <AdminCategoriesModal
                isOpen={categoriesModalOpen}
                onClose={() => setCategoriesModalOpen(false)}
                onUpdated={() => dispatch(fetchAllEvents(buildQuery()))}
            />
        </DataManagementLayout>
    );
}
