import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import analyticsReducer, { fetchAnalytics, clearAnalyticsError } from "../src/store/analytics/analyticsSlice.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Analytics Client: analyticsSlice initial state and actions", () => {
    const initialState = analyticsReducer(undefined, { type: "@@INIT" });
    assert.equal(initialState.loading, false);
    assert.equal(initialState.snapshot, null);
    assert.equal(initialState.error, null);

    const withErrorState = analyticsReducer({ loading: false, snapshot: null, error: "Network error" }, clearAnalyticsError());
    assert.equal(withErrorState.error, null, "clearAnalyticsError should reset error to null");
});

test("Analytics Client: analyticsSlice extraReducers handle pending, fulfilled, rejected", () => {
    const pendingState = analyticsReducer(undefined, { type: fetchAnalytics.pending.type });
    assert.equal(pendingState.loading, true);
    assert.equal(pendingState.error, null);

    const mockSnapshot = {
        metrics: { totalRevenue: 1500, totalBookings: 12 },
        trends: [{ label: "Oct 1", revenue: 500, bookings: 4, events: 1 }],
        topEvents: [{ title: "Tech Conf", revenue: 1000, bookings: 8 }],
        topCategories: [{ name: "Tech", revenue: 1500, count: 12 }],
    };

    const fulfilledState = analyticsReducer(pendingState, {
        type: fetchAnalytics.fulfilled.type,
        payload: mockSnapshot,
    });
    assert.equal(fulfilledState.loading, false);
    assert.deepEqual(fulfilledState.snapshot, mockSnapshot);

    const rejectedState = analyticsReducer(pendingState, {
        type: fetchAnalytics.rejected.type,
        payload: "Failed to fetch analytics",
    });
    assert.equal(rejectedState.loading, false);
    assert.equal(rejectedState.error, "Failed to fetch analytics");
});

test("Analytics Client: Analytics.jsx contains 3-mode selectors, chart modes, and dynamic page title", () => {
    const pagePath = path.resolve(__dirname, "../src/pages/Analytics.jsx");
    const content = fs.readFileSync(pagePath, "utf-8");

    // Dynamic page title
    assert.ok(content.includes('usePageTitle("Analytics"'), "Analytics page must set dynamic page title");

    // Canonical imports: formatMoney from currency utils, formatDate from timezone utils
    assert.ok(content.includes('import { formatMoney } from "../utils/currency"'), "Must import canonical formatMoney from currency utils");
    assert.ok(content.includes('import { formatDate } from "../utils/timezone"'), "Must import canonical formatDate from timezone utils");
    assert.ok(content.includes("usePreferences"), "Analytics page must use usePreferences hook");

    // No reference error: formatMoney must NOT be destructured from usePreferences
    assert.ok(!content.includes("const { formatMoney"), "Must not destructure formatMoney from usePreferences");

    // 3 Metric Modes: Revenue, Bookings, Events
    assert.ok(content.includes('setMetricMode("revenue")'), "Must support Revenue metric mode");
    assert.ok(content.includes('setMetricMode("bookings")'), "Must support Bookings metric mode");
    assert.ok(content.includes('setMetricMode("events")'), "Must support Events metric mode");

    // 3 Chart / Graph Visualization Modes: Bar, Line, Area
    assert.ok(content.includes('setChartType("bar")'), "Must support Bar Chart mode");
    assert.ok(content.includes('setChartType("line")'), "Must support Line Chart mode");
    assert.ok(content.includes('setChartType("area")'), "Must support Area Chart mode");

    // 3 View Modes for Top Events: Revenue, Bookings, Average
    assert.ok(content.includes('setEventsSortMode("revenue")'), "Must support Top Events Revenue mode");
    assert.ok(content.includes('setEventsSortMode("bookings")'), "Must support Top Events Bookings mode");
    assert.ok(content.includes('setEventsSortMode("average")'), "Must support Top Events Average mode");

    // 3 View Modes for Categories: Revenue, Count, Share
    assert.ok(content.includes('setCatViewMode("revenue")'), "Must support Categories Revenue mode");
    assert.ok(content.includes('setCatViewMode("count")'), "Must support Categories Count mode");
    assert.ok(content.includes('setCatViewMode("share")'), "Must support Categories Share mode");

    // Fixed Chart Plotting Boundaries: Separated Y-axis, Plot Area, and X-axis
    assert.ok(content.includes("w-12 sm:w-16 shrink-0"), "Dedicated reserved width for Y-axis label boundary");
    assert.ok(content.includes("border-r border-gray-200 dark:border-gray-700"), "Fixed vertical plotting divider");
    assert.ok(content.includes("border-b border-gray-200 dark:border-gray-700"), "Fixed horizontal plotting baseline divider");
    assert.ok(content.includes("overflow-hidden"), "Plot area and card bounded with overflow-hidden");

    // Filter by Event & Timeframe
    assert.ok(content.includes("selectedEvent"), "Must support selecting individual event");
    assert.ok(content.includes("timeFrame"), "Must support selecting timeframe");
    assert.ok(content.includes("eventId: selectedEvent"), "Must pass selectedEvent as eventId to fetchAnalytics");

    // Centralized Custom Tooltip used everywhere
    assert.ok(content.includes("<Tooltip"), "Must use centralized Tooltip component for hover popups");

    // Export report feature
    assert.ok(content.includes("handleExportReport"), "Must provide report export capability");

    // Dark Mode Theme Tokens
    assert.ok(content.includes("dark:bg-gray-800"), "Must have dark background tokens");
    assert.ok(content.includes("dark:border-gray-700"), "Must have dark border tokens");
    assert.ok(content.includes("dark:text-gray-100"), "Must have dark text tokens");
});

test("Analytics Client: Categories Attended renders Bar Graph with scale ticks, mode reordering, and tooltips", () => {
    const pagePath = path.resolve(__dirname, "../src/pages/Analytics.jsx");
    const content = fs.readFileSync(pagePath, "utf-8");

    // Dynamic Role-Aware Titles & Toggle Label
    assert.ok(content.includes('isUser && "Categories Attended"'), "Must display 'Categories Attended' for user role");
    assert.ok(content.includes('isOrganizer && "Top Categories"'), "Must display 'Top Categories' for organizer role");
    assert.ok(content.includes('isAdmin && "Platform Categories"'), "Must display 'Platform Categories' for admin role");
    assert.ok(content.includes('isUser ? "Spent" : "Sales"'), "Must display 'Spent' for user and 'Sales' for organizer/admin");

    // Bar Graph Axis / Scale Ticks
    assert.ok(content.includes("maxCatRevenue * 0.25"), "Scale ticks must calculate 25% marker");
    assert.ok(content.includes("maxCatRevenue * 0.5"), "Scale ticks must calculate 50% marker");
    assert.ok(content.includes("maxCatRevenue * 0.75"), "Scale ticks must calculate 75% marker");

    // Mode-based sorting and proportional scaling
    assert.ok(content.includes("sortedCategories"), "Must sort categories dynamically based on active mode");
    assert.ok(content.includes("maxCatRevenue"), "Must compute max category revenue for bar scaling");
    assert.ok(content.includes("maxCatCount"), "Must compute max category count for bar scaling");

    // Zero vs non-zero bar rendering (no ghost bars, no zero-width collapse)
    assert.ok(content.includes("barWidthPct > 0 ? Math.max(Math.min(barWidthPct, 100), 3) : 0"), "Must clamp non-zero bars to min 3% and zero values to 0%");

    // Tooltip and accessibility on each bar
    assert.ok(content.includes("aria-label={tooltipContent}"), "Each bar must have accessible aria-label");
    assert.ok(content.includes("tabIndex={0}"), "Each bar must be keyboard-focusable");
});
