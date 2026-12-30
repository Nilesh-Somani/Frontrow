import { useCallback, useEffect, useState, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchAnalytics } from "../store/analytics/analyticsSlice";
import { fetchEvents, fetchMyEvents } from "../store/events/eventsSlice";
import {
    ArrowUpIcon,
    ArrowDownIcon,
    MoneyIcon,
    TotalBookingsIcon,
    EventsIcon,
    DownloadIcon,
    ChartIcon
} from "../components/Icon";
import PageLoader from "../components/PageLoader";
import AdminShell from "../layouts/AdminShell";
import { Select } from "../ui";
import { usePageTitle } from "../hooks/usePageTitle";
import { usePreferences } from "../hooks/usePreferences";
import { formatMoney } from "../utils/currency";
import { formatDate } from "../utils/timezone";
import { buildCsvContent } from "../utils/csv";
import Tooltip from "../ui/Tooltip";

function KpiCard({ label, value, icon: Icon, color }) {
    const colorMap = {
        purple: "bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400",
        green: "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400",
        blue: "bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400",
        orange: "bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400",
        pink: "bg-pink-100 dark:bg-pink-900/40 text-pink-600 dark:text-pink-400",
    };

    return (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 flex items-center justify-between shadow-xs overflow-hidden">
            <div className="min-w-0 pr-3">
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1 truncate">{label}</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-gray-100 tracking-tight truncate">{value}</p>
            </div>
            {Icon && (
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${colorMap[color] || colorMap.purple}`}>
                    <Icon className="w-6 h-6" />
                </div>
            )}
        </div>
    );
}

export default function Analytics() {
    usePageTitle("Analytics", { fallback: "Analytics Dashboard" });
    const dispatch = useDispatch();
    const { user } = useSelector((state) => state.auth);
    const { currency, language, timezone } = usePreferences();

    const role = user?.role || "user";
    const isAdmin = ["admin", "headAdmin"].includes(role);
    const isOrganizer = role === "organizer";
    const isUser = role === "user";

    const { events, myEvents } = useSelector((state) => state.events);
    const eventOptions = isOrganizer
        ? (myEvents || [])
        : (events || []);

    const { snapshot, loading, error } = useSelector((state) => state.analytics);

    // Filter controls
    const [selectedEvent, setSelectedEvent] = useState("all");
    const [timeFrame, setTimeFrame] = useState("7d");

    // Three Graph / View modes for Trend Card
    // Metric Mode: revenue | bookings | events
    const [metricMode, setMetricMode] = useState("revenue");
    // Chart View Mode: bar | line | area
    const [chartType, setChartType] = useState("bar");

    // Three View modes for Top Events Card: revenue | bookings | average
    const [eventsSortMode, setEventsSortMode] = useState("revenue");

    // Three View modes for Categories Card: revenue | count | share
    const [catViewMode, setCatViewMode] = useState("revenue");

    // Canonical currency formatter for Analytics bound to active preferences
    const formatMoneyVal = useCallback(
        (amount, { compact = false } = {}) => {
            return formatMoney({
                amount: Number(amount) || 0,
                fromCurrency: "INR",
                toCurrency: currency,
                locale: language,
                allowZero: true,
                compact,
            });
        },
        [currency, language]
    );

    useEffect(() => {
        if (isOrganizer) {
            dispatch(fetchMyEvents());
        } else if (isAdmin) {
            dispatch(fetchEvents());
        }
    }, [dispatch, isOrganizer, isAdmin]);

    useEffect(() => {
        dispatch(fetchAnalytics({ timeFrame, eventId: selectedEvent }));
    }, [dispatch, timeFrame, selectedEvent]);

    // Authoritative trend data array
    const rawTrends = snapshot?.trends;
    const trends = useMemo(() => {
        if (!rawTrends) return [];
        if (Array.isArray(rawTrends)) {
            return rawTrends;
        }
        if (rawTrends.labels && Array.isArray(rawTrends.labels)) {
            return rawTrends.labels.map((label, index) => ({
                label,
                bookings: rawTrends.bookings?.[index] || 0,
                revenue: rawTrends.revenue?.[index] || 0,
                events: rawTrends.events?.[index] || 0,
            }));
        }
        return [];
    }, [rawTrends]);

    // Active metric data mapping
    const getMetricVal = useCallback(
        (item) => {
            if (metricMode === "revenue") return Number(item.revenue || 0);
            if (metricMode === "bookings") return Number(item.bookings || 0);
            return Number(item.events || 0);
        },
        [metricMode]
    );

    const formatMetricVal = useCallback(
        (val, { compact = false } = {}) => {
            if (metricMode === "revenue") return formatMoneyVal(val, { compact });
            if (metricMode === "bookings") {
                return compact
                    ? Intl.NumberFormat(language, { notation: "compact" }).format(Math.round(val))
                    : `${val} ${val === 1 ? "booking" : "bookings"}`;
            }
            return compact
                ? Intl.NumberFormat(language, { notation: "compact" }).format(Math.round(val))
                : `${val} ${val === 1 ? "event" : "events"}`;
        },
        [metricMode, formatMoneyVal, language]
    );

    const metricLabel = useMemo(() => {
        if (metricMode === "revenue") return isUser ? "Spent" : "Revenue";
        if (metricMode === "bookings") return "Bookings";
        return isUser ? "Events Joined" : "Events";
    }, [metricMode, isUser]);

    const yAxisTicks = useMemo(() => {
        const rawMax = Math.max(...trends.map(getMetricVal), 0);

        if (metricMode === "revenue") {
            if (rawMax <= 0) {
                return [100, 75, 50, 25, 0];
            }
            let step = 25;
            if (rawMax <= 50) step = 10;
            else if (rawMax <= 100) step = 25;
            else if (rawMax <= 500) step = 100;
            else if (rawMax <= 2000) step = 500;
            else if (rawMax <= 10000) step = 2500;
            else step = Math.ceil(rawMax / 4 / 500) * 500;

            const ceiling = Math.ceil(rawMax / (step * 4)) * (step * 4) || (step * 4);
            return [ceiling, ceiling * 0.75, ceiling * 0.5, ceiling * 0.25, 0];
        }

        // For counts (bookings & events): strictly unique non-duplicate integers
        if (rawMax <= 0) {
            return [4, 3, 2, 1, 0];
        }
        if (rawMax <= 4) {
            return [4, 3, 2, 1, 0];
        }
        if (rawMax <= 8) {
            return [8, 6, 4, 2, 0];
        }
        if (rawMax <= 12) {
            return [12, 9, 6, 3, 0];
        }
        if (rawMax <= 16) {
            return [16, 12, 8, 4, 0];
        }
        if (rawMax <= 20) {
            return [20, 15, 10, 5, 0];
        }
        const step = Math.ceil(rawMax / 4);
        return [step * 4, step * 3, step * 2, step, 0];
    }, [trends, metricMode, getMetricVal]);

    const effectiveMaxVal = useMemo(() => {
        return yAxisTicks[0] > 0 ? yAxisTicks[0] : 1;
    }, [yAxisTicks]);

    const maxMetricVal = effectiveMaxVal;

    const rawMaxVal = useMemo(() => {
        return Math.max(...trends.map(getMetricVal), 0);
    }, [trends, getMetricVal]);

    const totalPeriodMetric = useMemo(() => {
        return trends.reduce((sum, item) => sum + getMetricVal(item), 0);
    }, [trends, getMetricVal]);

    // Sorted top events based on active mode
    const sortedTopEvents = useMemo(() => {
        const raw = snapshot?.topEvents || [];
        return [...raw].sort((a, b) => {
            if (eventsSortMode === "revenue") {
                return (b.revenue || 0) - (a.revenue || 0);
            }
            if (eventsSortMode === "bookings") {
                return (b.bookings || 0) - (a.bookings || 0);
            }
            const avgA = (a.revenue || 0) / Math.max(a.bookings || 1, 1);
            const avgB = (b.revenue || 0) / Math.max(b.bookings || 1, 1);
            return avgB - avgA;
        });
    }, [snapshot?.topEvents, eventsSortMode]);

    // Category distribution calculations
    const totalCatRevenue = useMemo(() => {
        return (snapshot?.topCategories || []).reduce((sum, c) => sum + (c.revenue || 0), 0);
    }, [snapshot?.topCategories]);

    const totalCatCount = useMemo(() => {
        return (snapshot?.topCategories || []).reduce((sum, c) => sum + (c.count || 0), 0);
    }, [snapshot?.topCategories]);

    const maxCatRevenue = useMemo(() => {
        const rawMax = Math.max(...(snapshot?.topCategories || []).map((c) => Number(c.revenue) || 0), 0);
        if (rawMax <= 0) return 100;
        let step = 25;
        if (rawMax <= 50) step = 10;
        else if (rawMax <= 100) step = 25;
        else if (rawMax <= 500) step = 100;
        else if (rawMax <= 2000) step = 500;
        else if (rawMax <= 10000) step = 2500;
        else step = Math.ceil(rawMax / 4 / 500) * 500;

        return Math.ceil(rawMax / (step * 4)) * (step * 4) || (step * 4);
    }, [snapshot?.topCategories]);

    const maxCatCount = useMemo(() => {
        const rawMax = Math.max(...(snapshot?.topCategories || []).map((c) => Number(c.count) || 0), 0);
        if (rawMax <= 0) return 4;
        if (rawMax <= 4) return 4;
        if (rawMax <= 8) return 8;
        if (rawMax <= 12) return 12;
        if (rawMax <= 16) return 16;
        if (rawMax <= 20) return 20;
        return Math.ceil(rawMax / 4) * 4;
    }, [snapshot?.topCategories]);

    const catXAxisTicks = useMemo(() => {
        if (catViewMode === "share") {
            return [
                { pct: 0, label: "0%" },
                { pct: 25, label: "25%" },
                { pct: 50, label: "50%" },
                { pct: 75, label: "75%" },
                { pct: 100, label: "100%" }
            ];
        }
        if (catViewMode === "revenue") {
            return [
                { pct: 0, label: formatMoneyVal(0, { compact: true }) },
                { pct: 25, label: formatMetricVal(maxCatRevenue * 0.25, { compact: true }) },
                { pct: 50, label: formatMetricVal(maxCatRevenue * 0.5, { compact: true }) },
                { pct: 75, label: formatMetricVal(maxCatRevenue * 0.75, { compact: true }) },
                { pct: 100, label: formatMetricVal(maxCatRevenue, { compact: true }) }
            ];
        }
        // Count mode
        return [
            { pct: 0, label: "0" },
            { pct: 25, label: String(Math.round(maxCatCount * 0.25)) },
            { pct: 50, label: String(Math.round(maxCatCount * 0.5)) },
            { pct: 75, label: String(Math.round(maxCatCount * 0.75)) },
            { pct: 100, label: String(maxCatCount) }
        ];
    }, [catViewMode, maxCatRevenue, maxCatCount, formatMoneyVal, formatMetricVal]);

    const sortedCategories = useMemo(() => {
        const list = [...(snapshot?.topCategories || [])];
        if (catViewMode === "revenue") {
            return list.sort((a, b) => (Number(b.revenue) || 0) - (Number(a.revenue) || 0) || (Number(b.count) || 0) - (Number(a.count) || 0));
        }
        if (catViewMode === "count") {
            return list.sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0) || (Number(b.revenue) || 0) - (Number(a.revenue) || 0));
        }
        // Share mode: sort by percentage share descending
        return list.sort((a, b) => {
            const shareA = totalCatRevenue > 0
                ? ((Number(a.revenue) || 0) / totalCatRevenue)
                : totalCatCount > 0
                ? ((Number(a.count) || 0) / totalCatCount)
                : 0;
            const shareB = totalCatRevenue > 0
                ? ((Number(b.revenue) || 0) / totalCatRevenue)
                : totalCatCount > 0
                ? ((Number(b.count) || 0) / totalCatCount)
                : 0;
            return shareB - shareA;
        });
    }, [snapshot?.topCategories, catViewMode, totalCatRevenue, totalCatCount]);

    // Export report action
    const handleExportReport = () => {
        if (!snapshot) return;
        const rows = [
            ["Frontrow Analytics Report"],
            ["Generated At", new Date().toISOString()],
            ["Timeframe", timeFrame],
            ["Role", role],
            ["Scope", selectedEvent === "all" ? "All Events" : `Event ID: ${selectedEvent}`],
            [],
            ["Summary Metrics"],
            ["Total Revenue / Spent", snapshot.metrics?.totalRevenue ?? 0],
            ["Total Bookings", snapshot.metrics?.totalBookings ?? 0],
            ["Active Events", snapshot.metrics?.activeEvents ?? 0],
            ["Total Users", snapshot.metrics?.totalUsers ?? 0],
            ["Total Events", snapshot.metrics?.totalEvents ?? 0],
            [],
            ["Trend Breakdown"],
            ["Date Label", "Revenue", "Bookings", "Events"],
            ...trends.map((t) => [t.label, t.revenue || 0, t.bookings || 0, t.events || 0]),
            [],
            ["Top Performing Events"],
            ["Title", "Bookings", "Revenue"],
            ...(snapshot.topEvents || []).map((e) => [
                e.title || "Untitled",
                e.bookings || 0,
                e.revenue || 0,
            ]),
            [],
            ["Top Categories"],
            ["Category Name", "Count", "Revenue"],
            ...(snapshot.topCategories || []).map((c) => [
                c.name || "General",
                c.count || 0,
                c.revenue || 0,
            ]),
        ];

        const csvContent = buildCsvContent(rows);
        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `frontrow-analytics-${timeFrame}-${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const mainContent = (
        <div className="min-h-[calc(100dvh-140px)] bg-gray-50 dark:bg-gray-900 transition-colors duration-200 flex-1 min-w-0">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {loading && !snapshot ? (
                    <PageLoader label="Loading analytics..." />
                ) : error ? (
                    <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-6 text-red-700 dark:text-red-300">
                        <p className="font-semibold text-lg mb-1">Unable to load analytics</p>
                        <p className="text-sm">{error}</p>
                    </div>
                ) : (
                    <>
                        {/* Header & Controls */}
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                            <div>
                                <h1 className="text-3xl font-extrabold text-gray-900 dark:text-gray-100 tracking-tight">
                                    {isAdmin && "Platform Analytics"}
                                    {isOrganizer && "Organizer Analytics"}
                                    {isUser && "My Activity"}
                                </h1>
                                <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm sm:text-base">
                                    {isAdmin && "Comprehensive platform growth, revenue breakdown and attendee insights"}
                                    {isOrganizer && "Track your event sales, booking volume and audience trends"}
                                    {isUser && "Review your ticket history, spending metrics and event participation"}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                                {!isUser && (
                                    <div className="w-56">
                                        <Select
                                            value={selectedEvent}
                                            onChange={(val) => setSelectedEvent(val)}
                                            placeholder="All Events"
                                            variant="filter"
                                            options={[
                                                { label: "All Events", value: "all" },
                                                ...eventOptions.map((ev) => ({
                                                    label: ev.title,
                                                    value: ev._id,
                                                })),
                                            ]}
                                        />
                                    </div>
                                )}

                                <div className="w-44">
                                    <Select
                                        value={timeFrame}
                                        onChange={(val) => setTimeFrame(val)}
                                        variant="filter"
                                        options={[
                                            { label: "Last 7 days", value: "7d" },
                                            { label: "Last 30 days", value: "30d" },
                                            { label: "Last 90 days", value: "90d" },
                                            { label: "Last year", value: "1y" },
                                        ]}
                                    />
                                </div>

                                <Tooltip content="Download analytics data as a CSV spreadsheet" variant="admin" placement="top">
                                    <button
                                        onClick={handleExportReport}
                                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-medium text-sm shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer"
                                    >
                                        <DownloadIcon size={18} />
                                        <span>Export Report</span>
                                    </button>
                                </Tooltip>
                            </div>
                        </div>

                        {/* KPI Summary Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
                            {isUser && (
                                <>
                                    <KpiCard label="Events Joined" value={snapshot?.metrics?.eventsJoined ?? 0} icon={EventsIcon} color="purple" />
                                    <KpiCard label="Upcoming Events" value={snapshot?.metrics?.upcomingEvents ?? 0} icon={EventsIcon} color="blue" />
                                    <KpiCard label="Tickets Purchased" value={snapshot?.metrics?.ticketsPurchased ?? 0} icon={TotalBookingsIcon} color="green" />
                                    <KpiCard label="Total Spent" value={formatMoneyVal(snapshot?.metrics?.totalSpent ?? 0)} icon={MoneyIcon} color="pink" />
                                </>
                            )}

                            {isOrganizer && (
                                <>
                                    <KpiCard label="Total Revenue" value={formatMoneyVal(snapshot?.metrics?.totalRevenue ?? 0)} icon={MoneyIcon} color="green" />
                                    <KpiCard label="Total Bookings" value={snapshot?.metrics?.totalBookings ?? 0} icon={TotalBookingsIcon} color="purple" />
                                    <KpiCard label="Events Created" value={snapshot?.metrics?.eventsCreated ?? 0} icon={EventsIcon} color="blue" />
                                    <KpiCard label="Active Events" value={snapshot?.metrics?.activeEvents ?? 0} icon={EventsIcon} color="orange" />
                                </>
                            )}

                            {isAdmin && (
                                <>
                                    <KpiCard label="Platform Revenue" value={formatMoneyVal(snapshot?.metrics?.totalRevenue ?? 0)} icon={MoneyIcon} color="green" />
                                    <KpiCard label="Total Bookings" value={snapshot?.metrics?.totalBookings ?? 0} icon={TotalBookingsIcon} color="purple" />
                                    <KpiCard label="Total Registered Users" value={snapshot?.metrics?.totalUsers ?? 0} icon={EventsIcon} color="blue" />
                                    <KpiCard label="Platform Events" value={snapshot?.metrics?.totalEvents ?? 0} icon={EventsIcon} color="orange" />
                                </>
                            )}
                        </div>

                        {/* Row 1: Interactive Trend Chart & Top Events */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
                            {/* Growth & Trend Card (7 Cols) */}
                            <div className="lg:col-span-7 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-xs flex flex-col justify-between overflow-hidden">
                                <div>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                                        <div>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                                                {isUser && "Event Participation & Activity"}
                                                {isOrganizer && "Revenue & Booking Trends"}
                                                {isAdmin && "Platform Growth Trends"}
                                            </h3>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Total in period: <span className="font-semibold text-gray-900 dark:text-gray-200">{formatMetricVal(totalPeriodMetric)}</span>
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            {/* 3 Metric Modes: Revenue | Bookings | Events */}
                                            <div className="flex bg-gray-100 dark:bg-gray-750 p-1 rounded-lg">
                                                <button
                                                    type="button"
                                                    onClick={() => setMetricMode("revenue")}
                                                    className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                        metricMode === "revenue"
                                                            ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                    }`}
                                                >
                                                    {isUser ? "Spent" : "Revenue"}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setMetricMode("bookings")}
                                                    className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                        metricMode === "bookings"
                                                            ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                    }`}
                                                >
                                                    Bookings
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setMetricMode("events")}
                                                    className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                        metricMode === "events"
                                                            ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                    }`}
                                                >
                                                    Events
                                                </button>
                                            </div>

                                            {/* 3 Graph / View Modes: Bar | Line | Area */}
                                            <div className="flex bg-gray-100 dark:bg-gray-750 p-1 rounded-lg">
                                                <Tooltip content="Bar Chart View" variant="admin" placement="top">
                                                    <button
                                                        type="button"
                                                        onClick={() => setChartType("bar")}
                                                        aria-label="Bar Chart"
                                                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                            chartType === "bar"
                                                                ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                                : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                        }`}
                                                    >
                                                        Bar
                                                    </button>
                                                </Tooltip>
                                                <Tooltip content="Line Chart View" variant="admin" placement="top">
                                                    <button
                                                        type="button"
                                                        onClick={() => setChartType("line")}
                                                        aria-label="Line Chart"
                                                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                            chartType === "line"
                                                                ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                                : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                        }`}
                                                    >
                                                        Line
                                                    </button>
                                                </Tooltip>
                                                <Tooltip content="Area Chart View" variant="admin" placement="top">
                                                    <button
                                                        type="button"
                                                        onClick={() => setChartType("area")}
                                                        aria-label="Area Chart"
                                                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                            chartType === "area"
                                                                ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                                : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                        }`}
                                                    >
                                                        Area
                                                    </button>
                                                </Tooltip>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Legend & Scale Info */}
                                    <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-2">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`w-3 h-3 rounded-full ${
                                                    metricMode === "revenue"
                                                        ? "bg-purple-500"
                                                        : metricMode === "bookings"
                                                        ? "bg-blue-500"
                                                        : "bg-emerald-500"
                                                }`}
                                            ></span>
                                            <span>Viewing {metricLabel}</span>
                                        </div>
                                        <span>Max: {formatMetricVal(rawMaxVal)}</span>
                                    </div>
                                </div>

                                {/* Active Visualization Rendering with Fixed Plot Boundaries */}
                                <div className="w-full pt-3 relative">
                                    {trends.length === 0 ? (
                                        <div className="h-48 sm:h-56 flex flex-col items-center justify-center text-center p-6 bg-gray-50 dark:bg-gray-750/50 rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
                                            <ChartIcon size={32} className="text-gray-400 mb-2" />
                                            <p className="text-sm font-medium text-gray-600 dark:text-gray-300">No trend activity in this period</p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Try expanding the timeframe or changing event filters</p>
                                        </div>
                                    ) : (
                                        <div className="w-full select-none">
                                            {/* Top section: Fixed Y-Axis Area + Fixed Graph Plot Area */}
                                            <div className="flex w-full h-48 sm:h-56">
                                                {/* 1. Dedicated Y-Axis Label Area (Fixed width, separated by vertical border line) */}
                                                <div className="w-12 sm:w-16 shrink-0 h-full flex flex-col justify-between py-1 pr-2 text-right border-r border-gray-200 dark:border-gray-700">
                                                    {yAxisTicks.map((tickVal, idx) => {
                                                        const formattedCompact = formatMetricVal(tickVal, { compact: true });
                                                        const formattedFull = formatMetricVal(tickVal);

                                                        return (
                                                            <div key={idx} className="relative flex items-center justify-end h-4">
                                                                <Tooltip content={formattedFull} variant="admin" placement="left">
                                                                    <span className="text-[10px] sm:text-xs font-mono text-gray-500 dark:text-gray-400 truncate cursor-default">
                                                                        {formattedCompact}
                                                                    </span>
                                                                </Tooltip>
                                                            </div>
                                                        );
                                                    })}
                                                </div>

                                                {/* 2. Fixed Graph Plot Area (Bounded region, content never pushes labels) */}
                                                <div className="relative flex-1 h-full overflow-hidden border-b border-gray-200 dark:border-gray-700">
                                                    {/* Horizontal Guide Gridlines aligned with Y ticks */}
                                                    <div className="absolute inset-0 flex flex-col justify-between pointer-events-none py-1">
                                                        {[0, 1, 2, 3, 4].map((i) => (
                                                            <div
                                                                key={i}
                                                                className={`w-full border-b ${
                                                                    i === 4
                                                                        ? "border-transparent"
                                                                        : "border-dashed border-gray-200 dark:border-gray-700"
                                                                }`}
                                                            />
                                                        ))}
                                                    </div>

                                                    {/* Render Active Chart Type */}
                                                    {chartType === "bar" ? (
                                                        /* Bar Chart */
                                                        <div className="relative z-10 h-full w-full flex items-end justify-between space-x-1 sm:space-x-2 px-1 sm:px-2 pb-0.5">
                                                            {trends.map((item, idx) => {
                                                                const val = getMetricVal(item);
                                                                const heightPct = val > 0 ? Math.max((val / maxMetricVal) * 100, 3) : 0;

                                                                return (
                                                                    <div key={`${item.label}-${idx}`} className="flex-1 flex flex-col items-center h-full justify-end group">
                                                                        <div className="relative w-full flex items-end justify-center h-full">
                                                                            <Tooltip
                                                                                content={`${item.label}: ${formatMetricVal(val)}`}
                                                                                variant="admin"
                                                                                placement="top"
                                                                                wrapperClassName="w-full h-full flex items-end justify-center"
                                                                            >
                                                                                <div
                                                                                    tabIndex={0}
                                                                                    role="img"
                                                                                    aria-label={`${item.label}: ${formatMetricVal(val)}`}
                                                                                    className={`w-full max-w-[36px] sm:max-w-[44px] rounded-t-md transition-all duration-300 cursor-pointer focus:outline-none focus:ring-2 focus:ring-purple-400 ${
                                                                                        metricMode === "revenue"
                                                                                            ? "bg-purple-500 hover:bg-purple-600 dark:bg-purple-600 dark:hover:bg-purple-500"
                                                                                            : metricMode === "bookings"
                                                                                            ? "bg-blue-500 hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
                                                                                            : "bg-emerald-500 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                                                                                    }`}
                                                                                    style={{ height: `${heightPct}%`, minHeight: val > 0 ? "4px" : "0px" }}
                                                                                />
                                                                            </Tooltip>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ) : (
                                                        /* SVG Line / Area Chart */
                                                        <div className="relative z-10 h-full w-full overflow-hidden">
                                                            <svg
                                                                viewBox="0 0 600 200"
                                                                className="w-full h-full overflow-hidden"
                                                                preserveAspectRatio="none"
                                                            >
                                                                <defs>
                                                                    <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                                                                        <stop
                                                                            offset="0%"
                                                                            stopColor={metricMode === "revenue" ? "#a855f7" : metricMode === "bookings" ? "#3b82f6" : "#10b981"}
                                                                            stopOpacity="0.45"
                                                                        />
                                                                        <stop
                                                                            offset="100%"
                                                                            stopColor={metricMode === "revenue" ? "#a855f7" : metricMode === "bookings" ? "#3b82f6" : "#10b981"}
                                                                            stopOpacity="0.02"
                                                                        />
                                                                    </linearGradient>
                                                                </defs>

                                                                {(() => {
                                                                    const count = trends.length;
                                                                    const pts = trends.map((item, idx) => {
                                                                        const val = getMetricVal(item);
                                                                        const x = count === 1 ? 300 : (idx / (count - 1)) * 560 + 20;
                                                                        const y = 180 - (maxMetricVal > 0 ? (val / maxMetricVal) * 164 : 0);
                                                                        return { x, y, item, val };
                                                                    });

                                                                    const strokeColor =
                                                                        metricMode === "revenue"
                                                                            ? "#a855f7"
                                                                            : metricMode === "bookings"
                                                                            ? "#3b82f6"
                                                                            : "#10b981";

                                                                    if (count === 1) {
                                                                        const singlePt = pts[0];
                                                                        return (
                                                                            <g>
                                                                                {chartType === "area" && (
                                                                                    <polygon
                                                                                        points={`20,188 20,${singlePt.y} 580,${singlePt.y} 580,188`}
                                                                                        fill="url(#areaGradient)"
                                                                                    />
                                                                                )}
                                                                                <line
                                                                                    x1="20"
                                                                                    y1={singlePt.y}
                                                                                    x2="580"
                                                                                    y2={singlePt.y}
                                                                                    stroke={strokeColor}
                                                                                    strokeWidth="3"
                                                                                    strokeDasharray="6 4"
                                                                                />
                                                                                <circle
                                                                                    cx={singlePt.x}
                                                                                    cy={singlePt.y}
                                                                                    r="6"
                                                                                    fill="#ffffff"
                                                                                    stroke={strokeColor}
                                                                                    strokeWidth="3"
                                                                                    tabIndex={0}
                                                                                    role="img"
                                                                                    aria-label={`${singlePt.item.label}: ${formatMetricVal(singlePt.val)}`}
                                                                                    data-tooltip={`${singlePt.item.label}: ${formatMetricVal(singlePt.val)}`}
                                                                                    data-tooltip-variant="admin"
                                                                                    data-tooltip-placement="top"
                                                                                    className="transition-all hover:scale-125 cursor-pointer dark:fill-gray-900 focus:outline-none"
                                                                                />
                                                                            </g>
                                                                        );
                                                                    }

                                                                    const polylinePoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

                                                                    return (
                                                                        <g>
                                                                            {chartType === "area" && (
                                                                                <polygon
                                                                                    points={`${pts[0].x.toFixed(1)},188 ${polylinePoints} ${pts[pts.length - 1].x.toFixed(1)},188`}
                                                                                    fill="url(#areaGradient)"
                                                                                />
                                                                            )}

                                                                            <polyline
                                                                                points={polylinePoints}
                                                                                fill="none"
                                                                                stroke={strokeColor}
                                                                                strokeWidth="3.5"
                                                                                strokeLinecap="round"
                                                                                strokeLinejoin="round"
                                                                            />

                                                                            {pts.map((p, idx) => (
                                                                                <circle
                                                                                    key={idx}
                                                                                    cx={p.x.toFixed(1)}
                                                                                    cy={p.y.toFixed(1)}
                                                                                    r="5"
                                                                                    fill="#ffffff"
                                                                                    stroke={strokeColor}
                                                                                    strokeWidth="3"
                                                                                    tabIndex={0}
                                                                                    role="img"
                                                                                    aria-label={`${p.item.label}: ${formatMetricVal(p.val)}`}
                                                                                    data-tooltip={`${p.item.label}: ${formatMetricVal(p.val)}`}
                                                                                    data-tooltip-variant="admin"
                                                                                    data-tooltip-placement="top"
                                                                                    className="transition-all hover:scale-125 cursor-pointer dark:fill-gray-900 focus:outline-none"
                                                                                />
                                                                            ))}
                                                                        </g>
                                                                    );
                                                                })()}
                                                            </svg>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* 3. Dedicated X-Axis Label Area (Offset by Y-axis width, bounded height) */}
                                            <div className="flex w-full h-8 sm:h-9 pt-2">
                                                {/* Left spacer matching Y-axis column width */}
                                                <div className="w-12 sm:w-16 shrink-0" />

                                                {/* X-axis labels strictly below graph plotting area */}
                                                <div className="flex-1 flex items-center justify-between px-1 sm:px-2 overflow-hidden">
                                                    {trends.map((item, idx) => (
                                                        <div key={idx} className="flex-1 flex justify-center overflow-hidden px-0.5">
                                                            <Tooltip content={item.label} variant="admin" placement="bottom">
                                                                <span className="text-[10px] sm:text-xs text-gray-500 dark:text-gray-400 text-center truncate max-w-[40px] sm:max-w-[60px] cursor-default block">
                                                                    {item.label}
                                                                </span>
                                                            </Tooltip>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Top Performing Events Card (5 Cols) */}
                            <div className="lg:col-span-5 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-xs flex flex-col justify-between overflow-hidden">
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <div>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                                                {isUser && "Your Recent Events"}
                                                {isOrganizer && "Top Performing Events"}
                                                {isAdmin && "Top Platform Events"}
                                            </h3>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                Ranked by {eventsSortMode === "revenue" ? "revenue" : eventsSortMode === "bookings" ? "bookings" : "average value"}
                                            </p>
                                        </div>

                                        {/* 3 View Modes for Events: Revenue | Bookings | Avg */}
                                        {!isUser && (
                                            <div className="flex bg-gray-100 dark:bg-gray-750 p-1 rounded-lg">
                                                <button
                                                    type="button"
                                                    onClick={() => setEventsSortMode("revenue")}
                                                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                        eventsSortMode === "revenue"
                                                            ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                    }`}
                                                >
                                                    Revenue
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setEventsSortMode("bookings")}
                                                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                        eventsSortMode === "bookings"
                                                            ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                    }`}
                                                >
                                                    Bookings
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setEventsSortMode("average")}
                                                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                        eventsSortMode === "average"
                                                            ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                    }`}
                                                >
                                                    Avg
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Events List */}
                                    <div className="space-y-3 mt-4">
                                        {sortedTopEvents.length === 0 ? (
                                            <div className="p-8 text-center bg-gray-50 dark:bg-gray-750/50 rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
                                                <p className="text-sm font-medium text-gray-600 dark:text-gray-300">No event records found</p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Bookings will automatically appear here once confirmed</p>
                                            </div>
                                        ) : (
                                            sortedTopEvents.map((ev, idx) => {
                                                const maxRev = Math.max(...sortedTopEvents.map((e) => e.revenue || 0), 1);
                                                const revBarPct = Math.min(((ev.revenue || 0) / maxRev) * 100, 100);

                                                return (
                                                    <div
                                                        key={ev.eventId || idx}
                                                        className="p-3.5 bg-gray-50 dark:bg-gray-750/70 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700/80 transition-colors border border-gray-100 dark:border-gray-700/50"
                                                    >
                                                        <div className="flex items-center justify-between mb-1.5">
                                                            <h4 className="font-semibold text-sm text-gray-900 dark:text-gray-100 truncate pr-3">
                                                                {ev.title || "Untitled Event"}
                                                            </h4>
                                                            {!isUser && (
                                                                <span className="font-bold text-sm text-gray-900 dark:text-gray-100 shrink-0">
                                                                    {eventsSortMode === "revenue" && formatMoneyVal(ev.revenue || 0)}
                                                                    {eventsSortMode === "bookings" && `${ev.bookings || 0} bookings`}
                                                                    {eventsSortMode === "average" && formatMoneyVal((ev.revenue || 0) / Math.max(ev.bookings || 1, 1))}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                                                            <span>{ev.bookings || 0} {ev.bookings === 1 ? "booking" : "bookings"}</span>
                                                            {!isUser && (
                                                                <span>Total: {formatMoneyVal(ev.revenue || 0)}</span>
                                                            )}
                                                        </div>

                                                        {/* Progress indicator */}
                                                        {!isUser && (
                                                            <div className="w-full bg-gray-200 dark:bg-gray-700 h-1.5 rounded-full mt-2 overflow-hidden">
                                                                <div
                                                                    className="bg-purple-600 dark:bg-purple-500 h-full rounded-full transition-all duration-300"
                                                                    style={{ width: `${Math.max(revBarPct, 4)}%` }}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Row 2: Categories, Recent Activity & Period Comparison */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                            {/* Categories Card with 3 View Modes */}
                            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-xs flex flex-col justify-between overflow-hidden">
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <div>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                                                {isUser && "Categories Attended"}
                                                {isOrganizer && "Top Categories"}
                                                {isAdmin && "Platform Categories"}
                                            </h3>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                Breakdown by {catViewMode === "revenue" ? (isUser ? "spending" : "sales") : catViewMode === "count" ? (isUser ? "events attended" : "ticket volume") : "market share"}
                                            </p>
                                        </div>

                                        {/* 3 View Modes: Revenue | Count | Share */}
                                        <div className="flex bg-gray-100 dark:bg-gray-750 p-1 rounded-lg">
                                            <button
                                                type="button"
                                                onClick={() => setCatViewMode("revenue")}
                                                className={`px-2 py-0.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                    catViewMode === "revenue"
                                                        ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                }`}
                                            >
                                                {isUser ? "Spent" : "Sales"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setCatViewMode("count")}
                                                className={`px-2 py-0.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                    catViewMode === "count"
                                                        ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                }`}
                                            >
                                                Count
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setCatViewMode("share")}
                                                className={`px-2 py-0.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                                                    catViewMode === "share"
                                                        ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-xs font-semibold"
                                                        : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                                }`}
                                            >
                                                Share
                                            </button>
                                        </div>
                                    </div>

                                    {/* Category Bar Graph Items */}
                                    <div className="space-y-3.5 mt-2">
                                        {sortedCategories.length === 0 ? (
                                            <div className="p-6 text-center bg-gray-50 dark:bg-gray-750/50 rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
                                                <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                                                    {isUser ? "No category attendance recorded yet" : "No category metrics available"}
                                                </p>
                                                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                                                    {isUser
                                                        ? "Book events across different categories to see your attendance breakdown here."
                                                        : "Bookings for your events will be aggregated here by category."}
                                                </p>
                                            </div>
                                        ) : (
                                            sortedCategories.map((cat, idx) => {
                                                const revVal = Number(cat.revenue) || 0;
                                                const countVal = Number(cat.count) || 0;

                                                const shareVal = totalCatRevenue > 0
                                                    ? (revVal / totalCatRevenue) * 100
                                                    : totalCatCount > 0
                                                    ? (countVal / totalCatCount) * 100
                                                    : 0;
                                                const sharePct = shareVal.toFixed(1);

                                                let barWidthPct = 0;
                                                let metricDisplay = "";
                                                let tooltipContent = "";

                                                if (catViewMode === "revenue") {
                                                    barWidthPct = maxCatRevenue > 0 ? (revVal / maxCatRevenue) * 100 : 0;
                                                    metricDisplay = formatMoneyVal(revVal);
                                                    tooltipContent = `${cat.name}: ${metricDisplay} (${totalCatRevenue > 0 ? ((revVal / totalCatRevenue) * 100).toFixed(1) : 0}% of ${isUser ? "spending" : "revenue"})`;
                                                } else if (catViewMode === "count") {
                                                    barWidthPct = maxCatCount > 0 ? (countVal / maxCatCount) * 100 : 0;
                                                    metricDisplay = `${countVal} ${countVal === 1 ? (isUser ? "attended" : "booking") : (isUser ? "attended" : "bookings")}`;
                                                    tooltipContent = `${cat.name}: ${countVal} ${isUser ? "events attended" : "bookings"} (${totalCatCount > 0 ? ((countVal / totalCatCount) * 100).toFixed(1) : 0}% of volume)`;
                                                } else {
                                                    barWidthPct = shareVal;
                                                    metricDisplay = `${sharePct}%`;
                                                    tooltipContent = `${cat.name}: ${sharePct}% share (${formatMoneyVal(revVal)} • ${countVal} ${isUser ? "attended" : "bookings"})`;
                                                }

                                                const renderedWidth = barWidthPct > 0 ? Math.max(Math.min(barWidthPct, 100), 3) : 0;

                                                return (
                                                    <div key={`${cat.name}-${idx}`} className="space-y-1.5">
                                                        <div className="flex items-center justify-between text-sm">
                                                            <Tooltip content={cat.name} variant="admin" placement="top">
                                                                <span className="font-medium text-gray-900 dark:text-gray-100 truncate pr-2 cursor-default">
                                                                    {cat.name}
                                                                </span>
                                                            </Tooltip>
                                                            <span className="font-semibold text-purple-600 dark:text-purple-400 shrink-0 font-mono text-xs sm:text-sm">
                                                                {metricDisplay}
                                                            </span>
                                                        </div>

                                                        <Tooltip content={tooltipContent} variant="admin" placement="top" wrapperClassName="block w-full">
                                                            <div
                                                                tabIndex={0}
                                                                role="img"
                                                                aria-label={tooltipContent}
                                                                className="w-full bg-gray-100 dark:bg-gray-700/60 h-3.5 rounded-full overflow-hidden cursor-pointer focus:outline-none focus:ring-1 focus:ring-purple-400 relative"
                                                            >
                                                                {/* Subtle reference gridlines matching the 25%, 50%, 75% scale */}
                                                                <div className="absolute inset-0 pointer-events-none">
                                                                    <div className="w-px h-full bg-gray-200/90 dark:bg-gray-600/50 absolute" style={{ left: "25%" }} />
                                                                    <div className="w-px h-full bg-gray-200/90 dark:bg-gray-600/50 absolute" style={{ left: "50%" }} />
                                                                    <div className="w-px h-full bg-gray-200/90 dark:bg-gray-600/50 absolute" style={{ left: "75%" }} />
                                                                </div>
                                                                <div
                                                                    className={`relative z-1 h-full rounded-full transition-all duration-300 ${
                                                                        catViewMode === "revenue"
                                                                            ? "bg-gradient-to-r from-purple-500 to-indigo-600 dark:from-purple-500 dark:to-indigo-400"
                                                                            : catViewMode === "count"
                                                                            ? "bg-gradient-to-r from-blue-500 to-cyan-500 dark:from-blue-500 dark:to-cyan-400"
                                                                            : "bg-gradient-to-r from-emerald-500 to-teal-500 dark:from-emerald-500 dark:to-teal-400"
                                                                    }`}
                                                                    style={{ width: `${renderedWidth}%` }}
                                                                />
                                                            </div>
                                                        </Tooltip>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>

                                    {/* Dedicated X-Axis Scale directly underneath the bar plotting area */}
                                    {sortedCategories.length > 0 && (
                                        <div className="mt-5 pt-2 border-t border-gray-200 dark:border-gray-700">
                                            {/* Tick marks */}
                                            <div className="relative w-full h-1.5">
                                                {[0, 25, 50, 75, 100].map((pct) => (
                                                    <div
                                                        key={pct}
                                                        className="absolute top-0 w-px h-1.5 bg-gray-300 dark:bg-gray-600 -translate-x-1/2"
                                                        style={{ left: `${pct}%` }}
                                                    />
                                                ))}
                                            </div>
                                            {/* Tick labels */}
                                            <div className="relative w-full h-4 mt-0.5">
                                                {catXAxisTicks.map((tick) => (
                                                    <span
                                                        key={tick.pct}
                                                        className="absolute text-[10px] sm:text-xs font-mono text-gray-500 dark:text-gray-400"
                                                        style={{
                                                            left: `${tick.pct}%`,
                                                            transform: tick.pct === 0 ? "none" : tick.pct === 100 ? "translateX(-100%)" : "translateX(-50%)",
                                                        }}
                                                    >
                                                        {tick.label}
                                                    </span>
                                                ))}
                                            </div>
                                            <div className="flex justify-between items-center text-[10px] text-gray-400 dark:text-gray-500 mt-1">
                                                <span>0</span>
                                                <span>
                                                    Scale: {catViewMode === "revenue" ? "Amount" : catViewMode === "count" ? "Count" : "Share"}
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Recent Activity Card */}
                            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-xs flex flex-col justify-between overflow-hidden">
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-1">Recent Activity</h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">Latest bookings and confirmed actions</p>

                                    <div className="space-y-4">
                                        {(snapshot?.recentActivity || []).length === 0 ? (
                                            <div className="p-6 text-center bg-gray-50 dark:bg-gray-750/50 rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
                                                <p className="text-sm font-medium text-gray-600 dark:text-gray-300">No recent activity</p>
                                            </div>
                                        ) : (
                                            (snapshot?.recentActivity || []).map((act, idx) => (
                                                <div key={idx} className="flex items-start space-x-3">
                                                    <div className="w-8 h-8 bg-purple-100 dark:bg-purple-900/40 rounded-full flex items-center justify-center mt-0.5 shrink-0">
                                                        <TotalBookingsIcon className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                                                            {isUser ? "You joined an event" : act.title}
                                                        </p>
                                                        <p className="text-xs text-gray-600 dark:text-gray-400 truncate">{act.event}</p>
                                                        <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">
                                                            {formatDate(act.createdAt, timezone, language)}
                                                        </p>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Period Comparison Card */}
                            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-xs flex flex-col justify-between overflow-hidden">
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-1">
                                        {isUser && "Participation Change"}
                                        {isOrganizer && "Performance Change"}
                                        {isAdmin && "Platform Growth Change"}
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">
                                        Compared to previous {timeFrame}
                                    </p>

                                    <div className="space-y-5">
                                        <div className="flex items-center justify-between p-3.5 bg-gray-50 dark:bg-gray-750/70 rounded-xl border border-gray-100 dark:border-gray-700/50">
                                            <div>
                                                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                                    {isUser ? "Events Joined" : "Bookings Volume"}
                                                </span>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Period over period</p>
                                            </div>

                                            <div
                                                className={`flex items-center text-sm font-bold ${
                                                    (snapshot?.comparison?.bookingsChange ?? 0) >= 0
                                                        ? "text-emerald-600 dark:text-emerald-400"
                                                        : "text-red-600 dark:text-red-400"
                                                }`}
                                            >
                                                {(snapshot?.comparison?.bookingsChange ?? 0) >= 0 ? (
                                                    <ArrowUpIcon className="w-4 h-4 mr-1 shrink-0" />
                                                ) : (
                                                    <ArrowDownIcon className="w-4 h-4 mr-1 shrink-0" />
                                                )}
                                                <span>{Math.abs(snapshot?.comparison?.bookingsChange ?? 0)}%</span>
                                            </div>
                                        </div>

                                        {!isUser && (
                                            <div className="flex items-center justify-between p-3.5 bg-gray-50 dark:bg-gray-750/70 rounded-xl border border-gray-100 dark:border-gray-700/50">
                                                <div>
                                                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Revenue Volume</span>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Period over period</p>
                                                </div>

                                                <div
                                                    className={`flex items-center text-sm font-bold ${
                                                        (snapshot?.comparison?.revenueChange ?? 0) >= 0
                                                            ? "text-emerald-600 dark:text-emerald-400"
                                                            : "text-red-600 dark:text-red-400"
                                                    }`}
                                                >
                                                    {(snapshot?.comparison?.revenueChange ?? 0) >= 0 ? (
                                                        <ArrowUpIcon className="w-4 h-4 mr-1 shrink-0" />
                                                    ) : (
                                                        <ArrowDownIcon className="w-4 h-4 mr-1 shrink-0" />
                                                    )}
                                                    <span>{Math.abs(snapshot?.comparison?.revenueChange ?? 0)}%</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <p className="text-xs text-gray-400 dark:text-gray-500 pt-6">
                                    Metrics recalculate automatically every 2 minutes or on filter change.
                                </p>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );

    return isAdmin ? <AdminShell>{mainContent}</AdminShell> : mainContent;
}