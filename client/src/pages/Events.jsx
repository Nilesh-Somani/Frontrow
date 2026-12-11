import { useEffect, useState, useTransition, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { GridIcon, ListIcon } from "../components/Icon";
import EventGridCard from "../components/events/EventGridCard";
import EventListCard from "../components/events/EventListCard";
import { fetchEvents } from "../store/events/eventsSlice";
import { fetchCategories } from "../store/category/categorySlice";
import { fetchBaseEventFilters } from "../store/events/eventFiltersSlice";
import { fetchSavedEvents } from "../store/user/userSlice";
import { parseEventUrl, buildEventUrl } from "../utils/routeUtils";
import { filterPublicCategories } from "../utils/categoryUtils";
import { getTodayISO } from "../utils/dateUtils";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";
import {
    Input,
    SearchInput,
    Select,
    DatePicker,
    SkeletonCard,
    Tooltip,
} from "../ui";

const FILTERS_OPEN_SESSION_KEY = "frontrow_events_filters_open";

const INLINE_SORT_OPTIONS = [
    { label: "Sort: Soonest First", value: "date:asc" },
    { label: "Sort: Latest First", value: "date:desc" },
    { label: "Sort: Price (Low to High)", value: "price:asc" },
    { label: "Sort: Price (High to Low)", value: "price:desc" },
    { label: "Sort: Most Popular", value: "popularity:desc" },
    { label: "Sort: Title (A–Z)", value: "title:asc" },
    { label: "Sort: Title (Z–A)", value: "title:desc" },
];

export default function Events() {
    const dispatch = useDispatch();
    const routeLocation = useLocation();
    const navigate = useNavigate();
    const [, startTransition] = useTransition();

    /* ----------------------------- Redux State ----------------------------- */
    const { events = [], loading, error, total = 0 } = useSelector((state) => state.events);
    const { categories = [] } = useSelector((state) => state.categories || {});
    const { tags = [] } = useSelector((state) => state.eventFilters || {});
    const authUser = useSelector((state) => state.auth?.user);

    /* ----------------------------- URL Parameters (Semantic Path) ----------------------------- */
    const activeFilters = useMemo(() => {
        return parseEventUrl(routeLocation.pathname, routeLocation.search, routeLocation.hash);
    }, [routeLocation.pathname, routeLocation.search, routeLocation.hash]);

    // Backward compatibility: canonicalize any legacy query string or hash to clean semantic path
    useEffect(() => {
        if (routeLocation.search || routeLocation.hash) {
            const canonicalUrl = buildEventUrl(activeFilters);
            navigate(canonicalUrl, { replace: true });
        }
    }, [routeLocation.search, routeLocation.hash, activeFilters, navigate]);

    const search = activeFilters.search || "";
    const category = activeFilters.category || "";
    const tag = activeFilters.tag || "";
    const location = activeFilters.location || "";
    const dateFrom = activeFilters.dateFrom || "";
    const dateTo = activeFilters.dateTo || "";
    const sortBy = activeFilters.sortBy || "date";
    const order = activeFilters.order || "asc";
    const myEvents = activeFilters.myEvents === true;
    const allEvents = activeFilters.allEvents === true;
    const section = activeFilters.section || "";
    const showAllEvents = section === "all";
    const isUpcomingOnlyMode = !showAllEvents && !dateFrom && !dateTo && !myEvents && !allEvents;
    const effectiveDateFrom = dateFrom || (isUpcomingOnlyMode ? getTodayISO() : "");
    const page = Math.max(1, Number(activeFilters.page) || 1);
    const view = activeFilters.view || "grid";

    /* ----------------------------- Dynamic Page Title ----------------------------- */
    const pageTitle = category
        ? `${category} Events`
        : search
        ? `Search: "${search}"`
        : myEvents
        ? "My Events"
        : "Events";
    usePageTitle(pageTitle, { isDynamic: !!category || !!search, fallback: "Events" });

    /* ----------------------------- Local UI States ----------------------------- */
    // Second filter row is hidden by default (false) and preserved across the browser session
    const [isFiltersOpen, setIsFiltersOpen] = useState(() => {
        try {
            if (typeof window !== "undefined" && window.sessionStorage) {
                return window.sessionStorage.getItem(FILTERS_OPEN_SESSION_KEY) === "true";
            }
        } catch {
            // Ignore storage access errors (e.g. restricted privacy mode)
        }
        return false;
    });
    const [localSearch, setLocalSearch] = useState(search);
    const [localLocation, setLocalLocation] = useState(location);
    const [draftTag, setDraftTag] = useState(tag);
    const [draftDateFrom, setDraftDateFrom] = useState(dateFrom);
    const [draftDateTo, setDraftDateTo] = useState(dateTo);
    const [draftSortBy, setDraftSortBy] = useState(sortBy);
    const [draftOrder, setDraftOrder] = useState(order);

    // Persist collapsible filter panel state in sessionStorage for the current browser session
    useEffect(() => {
        try {
            if (typeof window !== "undefined" && window.sessionStorage) {
                window.sessionStorage.setItem(FILTERS_OPEN_SESSION_KEY, String(isFiltersOpen));
            }
        } catch {
            // Ignore storage write errors
        }
    }, [isFiltersOpen]);

    // Synchronize local staged filter inputs when URL changes (e.g. back/forward or external navigation)
    const [prevUrlFilters, setPrevUrlFilters] = useState({
        search,
        location,
        tag,
        dateFrom,
        dateTo,
        sortBy,
        order,
    });
    if (
        prevUrlFilters.search !== search ||
        prevUrlFilters.location !== location ||
        prevUrlFilters.tag !== tag ||
        prevUrlFilters.dateFrom !== dateFrom ||
        prevUrlFilters.dateTo !== dateTo ||
        prevUrlFilters.sortBy !== sortBy ||
        prevUrlFilters.order !== order
    ) {
        setPrevUrlFilters({
            search,
            location,
            tag,
            dateFrom,
            dateTo,
            sortBy,
            order,
        });
        if (prevUrlFilters.search !== search) setLocalSearch(search);
        if (prevUrlFilters.location !== location) setLocalLocation(location);
        if (prevUrlFilters.tag !== tag) setDraftTag(tag);
        if (prevUrlFilters.dateFrom !== dateFrom) setDraftDateFrom(dateFrom);
        if (prevUrlFilters.dateTo !== dateTo) setDraftDateTo(dateTo);
        if (prevUrlFilters.sortBy !== sortBy) setDraftSortBy(sortBy);
        if (prevUrlFilters.order !== order) setDraftOrder(order);
    }

    /* ----------------------------- Load Base Filters Once ----------------------------- */
    useEffect(() => {
        dispatch(fetchCategories());
        dispatch(fetchBaseEventFilters());
    }, [dispatch]);

    useEffect(() => {
        if (authUser?._id && !authUser?.isScannerAccount) {
            dispatch(fetchSavedEvents());
        }
    }, [dispatch, authUser?._id, authUser?.isScannerAccount]);

    /* ----------------------------- URL Update Helpers (Semantic Paths) ----------------------------- */
    const applyFilterMap = (updates = {}) => {
        startTransition(() => {
            const next = { ...activeFilters };
            let shouldResetPage = false;

            Object.entries(updates).forEach(([key, value]) => {
                const isDefault =
                    value === undefined ||
                    value === null ||
                    value === "" ||
                    value === false ||
                    (key !== "section" && value === "all") ||
                    (key === "order" && value === "asc") ||
                    (key === "page" && Number(value) === 1) ||
                    (key === "view" && value === "grid");

                if (isDefault) {
                    delete next[key];
                } else {
                    next[key] = typeof value === "string" ? value.trim() : value;
                }

                if (key !== "page" && key !== "view") {
                    shouldResetPage = true;
                }
            });

            // Normalize sortBy/order pair: sortBy="date" is default unless order is "desc"
            const effectiveOrder = next.order || "asc";
            const effectiveSortBy = next.sortBy || "date";
            if (effectiveSortBy === "date" && effectiveOrder === "asc") {
                delete next.sortBy;
                delete next.order;
            } else if (effectiveOrder !== "asc" && !next.sortBy) {
                next.sortBy = "date";
            }

            if (shouldResetPage) {
                delete next.page;
            }

            navigate(buildEventUrl(next));
        });
    };

    const updateParam = (key, value) => {
        applyFilterMap({ [key]: value });
    };

    const hasPendingFilterChanges =
        localSearch.trim() !== search ||
        draftTag !== tag ||
        localLocation.trim() !== location ||
        draftDateFrom !== dateFrom ||
        draftDateTo !== dateTo ||
        draftSortBy !== sortBy ||
        draftOrder !== order;

    const applyStagedFilters = () => {
        applyFilterMap({
            search: localSearch,
            tag: draftTag,
            location: localLocation,
            dateFrom: draftDateFrom,
            dateTo: draftDateTo,
            sortBy: draftSortBy,
            order: draftOrder,
        });
    };

    const clearAllFilters = () => {
        setLocalSearch("");
        setLocalLocation("");
        setDraftTag("");
        setDraftDateFrom("");
        setDraftDateTo("");
        setDraftSortBy("date");
        setDraftOrder("asc");
        navigate("/events");
    };

    /* ----------------------------- Fetch Events on URL Change ----------------------------- */
    useEffect(() => {
        dispatch(
            fetchEvents({
                search,
                category,
                tag,
                location,
                dateFrom: effectiveDateFrom,
                dateTo,
                sortBy,
                order,
                myEvents,
                allEvents,
                page,
            })
        );
    }, [dispatch, search, category, tag, location, effectiveDateFrom, dateTo, sortBy, order, myEvents, allEvents, page]);

    /* ----------------------------- Active Filters Count ----------------------------- */
    const activeFiltersList = [];
    if (search) activeFiltersList.push({ label: `Search: "${search}"`, key: "search" });
    if (category) {
        const catObj = categories.find((c) => c.slug === category || c.name === category);
        activeFiltersList.push({ label: catObj?.name || category, key: "category" });
    }
    if (tag) activeFiltersList.push({ label: `Tag: #${tag}`, key: "tag" });
    if (location) activeFiltersList.push({ label: `Location: ${location}`, key: "location" });
    if (dateFrom) activeFiltersList.push({ label: `From: ${dateFrom}`, key: "dateFrom" });
    if (dateTo) activeFiltersList.push({ label: `To: ${dateTo}`, key: "dateTo" });
    if (myEvents) activeFiltersList.push({ label: "My Events", key: "myEvents" });
    if (allEvents) activeFiltersList.push({ label: "All Events (Admin)", key: "allEvents" });
    if (sortBy !== "date") activeFiltersList.push({ label: `Sorted by ${sortBy}`, key: "sortBy" });
    if (order !== "asc") {
        activeFiltersList.push({
            label: `Order: ${order === "desc" ? "Descending" : "Ascending"}`,
            key: "order",
        });
    }

    const activeFiltersCount = activeFiltersList.length;

    /* ----------------------------- Role Permissions ----------------------------- */
    const isOrganizer = hasPermission(authUser, ["events_create", "events_edit", "events_delete"]);
    const isAdmin = hasPermission(authUser, ["events_manage", "events_approve"]);

    /* ----------------------------- Filter Options ----------------------------- */
    const visibleCategories = useMemo(
        () => (myEvents || allEvents ? categories : filterPublicCategories(categories)),
        [categories, myEvents, allEvents]
    );

    const tagOptions = [
        { label: "All Tags", value: "" },
        ...tags.map((t) => ({ label: `#${t}`, value: t })),
    ];

    return (
        <main className="flex-1 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 pb-16 transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 tracking-tight">
                            {showAllEvents ? "All Events" : "Discover Upcoming Events"}
                        </h1>
                        <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm">
                            {showAllEvents
                                ? "Browse all upcoming and past public experiences, workshops, sports tournaments, and concerts"
                                : "Explore upcoming experiences, workshops, sports tournaments, and concerts"}
                        </p>
                    </div>

                    {/* Role-Specific Quick Toggles */}
                    <div className="flex items-center gap-2 flex-wrap">
                        {isOrganizer && (
                            <button
                                type="button"
                                onClick={() => updateParam("myEvents", !myEvents)}
                                className={`px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer flex items-center gap-2 border ${
                                    myEvents
                                        ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                                        : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750"
                                }`}
                            >
                                <span>{myEvents ? "✓ Showing My Events" : "View My Events"}</span>
                            </button>
                        )}

                        {isAdmin && (
                            <button
                                type="button"
                                onClick={() => updateParam("allEvents", !allEvents)}
                                className={`px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer flex items-center gap-2 border ${
                                    allEvents
                                        ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                                        : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750"
                                }`}
                            >
                                <span>{allEvents ? "✓ All Events (Admin Mode)" : "All Events (Admin Mode)"}</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Search Bar & Filter Toggle Bar */}
                <div className="bg-white dark:bg-gray-850 rounded-xl border border-gray-200 dark:border-gray-750 shadow-xs p-4 mb-4">
                    <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
                        <div className="flex-1 min-w-0">
                            <SearchInput
                                value={localSearch}
                                onChange={setLocalSearch}
                                onSearch={(val) => updateParam("search", val)}
                                placeholder="Search by title, description, or artist..."
                            />
                        </div>

                        {/* Inline Sort Control, Collapsible Filter Toggle & Apply Action */}
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                            <div className="w-full sm:w-52 shrink-0">
                                <Select
                                    aria-label="Sort events"
                                    value={`${draftSortBy}:${draftOrder}`}
                                    options={INLINE_SORT_OPTIONS}
                                    onChange={(val) => {
                                        const [nextSort, nextOrder] = String(val).split(":");
                                        setDraftSortBy(nextSort || "date");
                                        setDraftOrder(nextOrder || "asc");
                                    }}
                                    variant="filter"
                                />
                            </div>

                            <button
                                type="button"
                                aria-expanded={isFiltersOpen}
                                aria-controls="events-collapsible-filters"
                                onClick={() => setIsFiltersOpen((prev) => !prev)}
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition cursor-pointer shrink-0 ${
                                    isFiltersOpen
                                        ? "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800"
                                        : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750"
                                }`}
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                                </svg>
                                <span>Filters</span>
                                {activeFiltersCount > 0 && (
                                    <span className="bg-purple-600 text-white text-xs px-2 py-0.5 rounded-full font-semibold">
                                        {activeFiltersCount}
                                    </span>
                                )}
                                <svg
                                    className={`w-3.5 h-3.5 transition-transform duration-200 ${isFiltersOpen ? "rotate-180" : ""}`}
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                            </button>

                            <button
                                type="button"
                                onClick={applyStagedFilters}
                                className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                                <span>Apply Filters</span>
                                {hasPendingFilterChanges && (
                                    <span className="w-2 h-2 rounded-full bg-amber-300" aria-hidden="true" />
                                )}
                            </button>

                            {activeFiltersCount > 0 && (
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="text-xs text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-medium px-2 py-1 cursor-pointer whitespace-nowrap shrink-0"
                                >
                                    Clear all
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Discovery Scope (Upcoming vs All Events) + Category Chips */}
                    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-750 flex flex-col sm:flex-row sm:items-center gap-3">
                        {/* Upcoming vs All Events Segmented Toggle */}
                        <div
                            role="group"
                            aria-label="Event timeframe"
                            className="inline-flex items-center p-1 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shrink-0 self-start sm:self-auto"
                        >
                            <button
                                type="button"
                                onClick={() => updateParam("section", "")}
                                className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                                    !showAllEvents
                                        ? "bg-white dark:bg-gray-700 text-purple-700 dark:text-purple-300 shadow-2xs"
                                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                                }`}
                            >
                                Upcoming
                            </button>
                            <button
                                type="button"
                                onClick={() => updateParam("section", "all")}
                                className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                                    showAllEvents
                                        ? "bg-white dark:bg-gray-700 text-purple-700 dark:text-purple-300 shadow-2xs"
                                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                                }`}
                            >
                                All Events
                            </button>
                        </div>

                        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 no-scrollbar min-w-0 flex-1">
                            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider shrink-0 mr-1">
                                Categories:
                            </span>
                            <button
                                type="button"
                                onClick={() => updateParam("category", "")}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer shrink-0 ${
                                    !category
                                        ? "bg-purple-600 text-white shadow-xs"
                                        : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                                }`}
                            >
                                All
                            </button>
                            {visibleCategories.map((cat) => {
                                const catValue = cat.slug || cat.name;
                                const isActive = category === catValue || category === cat.name;

                                return (
                                    <button
                                        key={cat._id || catValue}
                                        type="button"
                                        onClick={() => updateParam("category", isActive ? "" : catValue)}
                                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer shrink-0 border ${
                                            isActive
                                                ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                                                : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-750"
                                        }`}
                                    >
                                        {cat.name}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Collapsible Filters Panel (Section 6) */}
                {isFiltersOpen && (
                    <div
                        id="events-collapsible-filters"
                        className="bg-white dark:bg-gray-850 rounded-xl border border-gray-200 dark:border-gray-750 shadow-xs p-5 mb-6 transition-all duration-200 animate-fadeIn"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <Select
                                    label="Tags Filter"
                                    value={draftTag}
                                    onChange={(val) => setDraftTag(val)}
                                    options={tagOptions}
                                    placeholder="All Tags"
                                    variant="filter"
                                />
                            </div>

                            <div>
                                <Input
                                    label="Location / City"
                                    placeholder="e.g. San Francisco, New York"
                                    value={localLocation}
                                    onChange={(val) => setLocalLocation(val)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            applyStagedFilters();
                                        }
                                    }}
                                />
                            </div>

                            <div>
                                <DatePicker
                                    label="From Date"
                                    placeholder="Start date"
                                    value={draftDateFrom}
                                    max={draftDateTo || undefined}
                                    variant="filter"
                                    showPresets={true}
                                    onChange={(val) => setDraftDateFrom(val)}
                                />
                            </div>

                            <div>
                                <DatePicker
                                    label="To Date"
                                    placeholder="End date"
                                    value={draftDateTo}
                                    min={draftDateFrom || undefined}
                                    variant="filter"
                                    showPresets={true}
                                    onChange={(val) => setDraftDateTo(val)}
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* Active Filter Pills Bar */}
                {activeFiltersCount > 0 && (
                    <div className="flex items-center gap-2 flex-wrap mb-6">
                        <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">Active filters:</span>
                        {activeFiltersList.map((f) => (
                            <span
                                key={f.key}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                            >
                                <span>{f.label}</span>
                                <Tooltip content={`Remove filter: ${f.label}`} variant="event" placement="top">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (f.key === "search") setLocalSearch("");
                                            if (f.key === "location") setLocalLocation("");
                                            updateParam(f.key, "");
                                        }}
                                        className="hover:text-purple-900 dark:hover:text-purple-100 cursor-pointer rounded-full"
                                        aria-label={`Remove filter ${f.label}`}
                                    >
                                        ×
                                    </button>
                                </Tooltip>
                            </span>
                        ))}
                    </div>
                )}

                {/* Toolbar: Results Count & View Toggle */}
                <div className="flex items-center justify-between mb-6">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        {loading ? "Searching events..." : `${total || events.length} event${events.length === 1 ? "" : "s"} found`}
                    </span>

                    <div className="flex items-center gap-1 bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-750 rounded-lg p-1">
                        <Tooltip content="Grid view" variant="event" placement="top">
                            <button
                                type="button"
                                onClick={() => updateParam("view", "grid")}
                                aria-label="Grid view"
                                className={`p-1.5 rounded-md transition cursor-pointer ${
                                    view === "grid"
                                        ? "bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300"
                                        : "text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300"
                                }`}
                            >
                                <GridIcon size={18} />
                            </button>
                        </Tooltip>
                        <Tooltip content="List view" variant="event" placement="top">
                            <button
                                type="button"
                                onClick={() => updateParam("view", "list")}
                                aria-label="List view"
                                className={`p-1.5 rounded-md transition cursor-pointer ${
                                    view === "list"
                                        ? "bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300"
                                        : "text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300"
                                }`}
                            >
                                <ListIcon size={18} />
                            </button>
                        </Tooltip>
                    </div>
                </div>

                {/* Error Banner */}
                {error && (
                    <div className="mb-6 p-4 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm">
                        {error}
                    </div>
                )}

                {/* Loading Skeleton */}
                {loading && (
                    view === "grid" ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {[...Array(6)].map((_, i) => (
                                <SkeletonCard key={i} />
                            ))}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="bg-white dark:bg-gray-800 rounded-lg shadow-xs animate-pulse p-4 h-32 border border-gray-100 dark:border-gray-700" />
                            ))}
                        </div>
                    )
                )}

                {/* Empty State */}
                {!loading && events.length === 0 && (
                    <div className="text-center py-16 bg-white dark:bg-gray-850 rounded-2xl border border-gray-200 dark:border-gray-750 p-8 max-w-lg mx-auto">
                        <div className="w-16 h-16 bg-purple-50 dark:bg-purple-950/60 rounded-full flex items-center justify-center mx-auto mb-4 text-purple-600 dark:text-purple-400">
                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </div>
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">
                            {isUpcomingOnlyMode ? "No upcoming events found" : "No events found"}
                        </h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                            {isUpcomingOnlyMode
                                ? "There are no upcoming events matching your current filters. You can include past events or clear your filters."
                                : "We couldn't find any events matching your selected search or filter criteria. Use \"Clear all\" above to view all events."}
                        </p>
                        {isUpcomingOnlyMode && (
                            <button
                                type="button"
                                onClick={() => updateParam("section", "all")}
                                className="px-4 py-2 rounded-lg border border-purple-600 dark:border-purple-400 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 text-xs font-semibold transition cursor-pointer"
                            >
                                Include Past Events
                            </button>
                        )}
                    </div>
                )}

                {/* Event Cards Display */}
                {!loading && events.length > 0 && (
                    view === "grid" ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {events.map((event) => (
                                <EventGridCard key={event._id} event={event} />
                            ))}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {events.map((event) => (
                                <EventListCard key={event._id} event={event} />
                            ))}
                        </div>
                    )
                )}

                {/* Semantic Pagination Controls */}
                {!loading && (total > 12 || page > 1) && (
                    <div className="mt-8 flex items-center justify-center gap-4">
                        <button
                            type="button"
                            disabled={page <= 1}
                            onClick={() => updateParam("page", page - 1)}
                            className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 disabled:opacity-40 disabled:cursor-not-allowed transition"
                        >
                            ← Previous
                        </button>
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                            Page {page} {total > 0 ? `of ${Math.ceil(total / 12)}` : ""}
                        </span>
                        <button
                            type="button"
                            disabled={events.length < 12 && (total === 0 || page >= Math.ceil(total / 12))}
                            onClick={() => updateParam("page", page + 1)}
                            className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 disabled:opacity-40 disabled:cursor-not-allowed transition"
                        >
                            Next →
                        </button>
                    </div>
                )}
            </div>
        </main>
    );
}