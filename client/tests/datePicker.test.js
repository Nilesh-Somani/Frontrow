import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    parseDateParts,
    normalizeDateString,
    formatPartsToISO,
    getDaysInMonth,
    compareDateStrings,
    isDateDisabled,
    clampDateToRange,
    addDaysISO,
    addMonthsISO,
    addYearsISO,
    buildCalendarGrid,
    formatDisplayDate,
    formatAccessibleDateLabel,
    getWeekdayLabels,
    getMonthLabels,
    getDefaultDatePresets,
    computeAdaptivePopoverMetrics,
} from "../src/utils/dateUtils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("DatePicker Architecture: Shared DatePicker exists in ui and components with full theming, accessibility, and portal support", () => {
    const uiDatePickerPath = path.resolve(__dirname, "../src/ui/DatePicker.jsx");
    const compDatePickerPath = path.resolve(__dirname, "../src/components/DatePicker.jsx");
    const uiIndexPath = path.resolve(__dirname, "../src/ui/index.js");

    assert.ok(fs.existsSync(uiDatePickerPath), "client/src/ui/DatePicker.jsx must exist");
    assert.ok(fs.existsSync(compDatePickerPath), "client/src/components/DatePicker.jsx must exist");

    const uiContent = fs.readFileSync(uiDatePickerPath, "utf-8");
    const compContent = fs.readFileSync(compDatePickerPath, "utf-8");
    const indexContent = fs.readFileSync(uiIndexPath, "utf-8");

    assert.ok(compContent.includes("../ui/DatePicker"), "components/DatePicker.jsx must re-export ui/DatePicker");
    assert.ok(indexContent.includes("DatePicker"), "ui/index.js must export DatePicker");

    // Portal rendering & collision detection
    assert.ok(uiContent.includes("createPortal"), "DatePicker must render popup via createPortal");
    assert.ok(uiContent.includes("document.body"), "DatePicker must portal into document.body");
    assert.ok(uiContent.includes("computeAdaptivePopoverMetrics"), "DatePicker must compute viewport-adaptive metrics");
    assert.ok(uiContent.includes("visualViewport"), "DatePicker must track visualViewport resize and scroll");

    // Theme variants & accents
    for (const variant of ["form", "filter", "admin", "hero", "settings", "compact"]) {
        assert.ok(uiContent.includes(`${variant}:`), `DatePicker must support '${variant}' variant`);
    }
    for (const accent of ["purple", "teal", "indigo", "blue", "emerald", "rose", "amber"]) {
        assert.ok(uiContent.includes(`${accent}:`), `DatePicker must support '${accent}' accent theme`);
    }
    for (const scale of ["regular", "compact", "ultra-compact"]) {
        assert.ok(uiContent.includes(scale), `DatePicker must support '${scale}' viewport-adaptive scale mode`);
    }

    // Accessibility attributes & keyboard navigation
    assert.ok(uiContent.includes('role="dialog"'), "Calendar popup must use role='dialog'");
    assert.ok(uiContent.includes('role="grid"'), "Day matrix must use role='grid'");
    assert.ok(uiContent.includes('aria-haspopup="dialog"'), "Trigger must declare aria-haspopup='dialog'");
    assert.ok(uiContent.includes("aria-selected"), "Day cells must expose aria-selected");
    assert.ok(uiContent.includes("aria-disabled"), "Day cells must expose aria-disabled");
    assert.ok(uiContent.includes("ArrowLeft") && uiContent.includes("ArrowRight"), "Must handle horizontal arrow keys");
    assert.ok(uiContent.includes("ArrowUp") && uiContent.includes("ArrowDown"), "Must handle vertical arrow keys");
    assert.ok(uiContent.includes("PageUp") && uiContent.includes("PageDown"), "Must handle PageUp/PageDown month/year keys");
    assert.ok(uiContent.includes("Escape"), "Must handle Escape key dismissal");
});

test("Global DatePicker Adoption: Zero native <input type='date'> in codebase and all date views use DatePicker", () => {
    const srcDir = path.resolve(__dirname, "../src");
    const files = [];

    function walkDir(dir) {
        const list = fs.readdirSync(dir);
        for (const file of list) {
            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
                walkDir(fullPath);
            } else if (file.endsWith(".jsx") || file.endsWith(".js")) {
                files.push(fullPath);
            }
        }
    }

    walkDir(srcDir);

    for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");
        lines.forEach((line, idx) => {
            const trimmed = line.trim();
            if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
                return;
            }
            assert.ok(
                !/type\s*=\s*["']date["']/i.test(trimmed),
                `Disallowed native <input type="date"> found in ${path.relative(srcDir, filePath)}:${idx + 1}`
            );
        });
    }

    // Verify all target pages/components import and render DatePicker
    const targetFiles = [
        "pages/Home.jsx",
        "pages/Events.jsx",
        "components/events/DetailsTab.jsx",
        "pages/AuditLogs.jsx",
        "pages/ErrorLogs.jsx",
        "pages/OrganizerApplication.jsx",
        "sections/UserSettings/OrganizationSection.jsx",
        "pages/Profile.jsx",
    ];

    for (const relPath of targetFiles) {
        const fullPath = path.join(srcDir, relPath);
        const content = fs.readFileSync(fullPath, "utf-8");
        assert.ok(
            content.includes("<DatePicker"),
            `${relPath} must use the global <DatePicker /> component`
        );
    }
});

test("Date Utils: Timezone-safe parsing, normalization, leap years, and calendar arithmetic", () => {
    // Valid parsing & normalization
    assert.deepEqual(parseDateParts("2026-11-16"), { year: 2026, month: 10, day: 16 });
    assert.equal(normalizeDateString("2026-11-16"), "2026-11-16");
    assert.equal(normalizeDateString("2026-11-16T18:30:00.000Z"), "2026-11-16");
    assert.equal(formatPartsToISO(2026, 0, 5), "2026-01-05");

    // Leap year validation
    assert.equal(getDaysInMonth(2024, 1), 29);
    assert.equal(getDaysInMonth(2026, 1), 28);
    assert.equal(normalizeDateString("2024-02-29"), "2024-02-29");
    assert.equal(normalizeDateString("2026-02-29"), "");
    assert.equal(normalizeDateString("2026-13-01"), "");
    assert.equal(normalizeDateString("invalid"), "");

    // Arithmetic & month-end clamping
    assert.equal(addDaysISO("2026-11-28", 5), "2026-12-03");
    assert.equal(addDaysISO("2026-03-01", -1), "2026-02-28");
    assert.equal(addMonthsISO("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonthsISO("2024-01-31", 1), "2024-02-29");
    assert.equal(addYearsISO("2024-02-29", 1), "2025-02-28");

    // Range comparison, disabled checks, and clamping
    assert.equal(compareDateStrings("2026-01-01", "2026-01-02"), -1);
    assert.equal(compareDateStrings("2026-05-10", "2026-05-10"), 0);
    assert.equal(compareDateStrings("2026-12-31", "2026-01-01"), 1);

    assert.equal(isDateDisabled("2026-11-10", { min: "2026-11-15" }), true);
    assert.equal(isDateDisabled("2026-11-20", { min: "2026-11-15", max: "2026-11-25" }), false);
    assert.equal(isDateDisabled("2026-11-18", { disabledDates: ["2026-11-18"] }), true);
    assert.equal(
        isDateDisabled("2026-11-15", {
            disabledDates: (_str, dateObj) => dateObj.getDay() === 0, // Sunday
        }),
        true
    );

    assert.equal(clampDateToRange("2026-11-01", { min: "2026-11-10", max: "2026-11-20" }), "2026-11-10");
    assert.equal(clampDateToRange("2026-11-25", { min: "2026-11-10", max: "2026-11-20" }), "2026-11-20");
});

test("Date Utils: 42-cell calendar grid, display formatting, weekday rotation, and presets", () => {
    const gridSun = buildCalendarGrid(2026, 10, {
        firstDayOfWeek: 0,
        selectedDate: "2026-11-16",
        todayDate: "2026-11-16",
        min: "2026-11-10",
    });

    assert.equal(gridSun.length, 42, "Calendar grid must always contain 42 cells (6 weeks)");
    const selectedCell = gridSun.find((c) => c.dateStr === "2026-11-16");
    assert.ok(selectedCell?.isSelected, "2026-11-16 must be marked selected");
    assert.ok(selectedCell?.isToday, "2026-11-16 must be marked today");
    assert.equal(selectedCell?.isDisabled, false);

    const disabledCell = gridSun.find((c) => c.dateStr === "2026-11-05");
    assert.equal(disabledCell?.isDisabled, true, "Dates before min must be marked disabled");

    // Weekday order rotation
    const sunWeekdays = getWeekdayLabels("en-US", 0);
    const monWeekdays = getWeekdayLabels("en-US", 1);
    assert.equal(sunWeekdays[0].dayIndex, 0);
    assert.equal(monWeekdays[0].dayIndex, 1);

    // Month labels & display formatting
    const months = getMonthLabels("en-US");
    assert.equal(months.length, 12);
    assert.equal(formatDisplayDate("2026-11-16", { format: "iso" }), "2026-11-16");
    assert.ok(formatDisplayDate("2026-11-16", { format: "medium", locale: "en-US" }).includes("2026"));

    const ariaLabel = formatAccessibleDateLabel("2026-11-16", {
        isToday: true,
        isSelected: true,
    });
    assert.ok(ariaLabel.includes("Today") && ariaLabel.includes("Selected"));

    const presets = getDefaultDatePresets("2026-11-16");
    assert.equal(presets[0].value, "2026-11-16");
    assert.equal(presets[1].value, "2026-11-17");
});

test("Viewport-Adaptive Sizing: computeAdaptivePopoverMetrics scales size and prevents out-of-view overflow across viewports", () => {
    // 1. Standard desktop viewport with ample space
    const desktopMetrics = computeAdaptivePopoverMetrics({
        triggerRect: { top: 200, bottom: 242, left: 300, right: 540, width: 240, height: 42 },
        viewportWidth: 1440,
        viewportHeight: 900,
    });
    assert.equal(desktopMetrics.scaleMode, "regular");
    assert.equal(desktopMetrics.placement, "bottom");
    assert.equal(desktopMetrics.width, 312);
    assert.equal(desktopMetrics.left, 300);

    // 2. Trigger near bottom-right corner on desktop -> flips to top and clamps left inside viewport
    const bottomRightMetrics = computeAdaptivePopoverMetrics({
        triggerRect: { top: 820, bottom: 860, left: 1250, right: 1420, width: 170, height: 40 },
        viewportWidth: 1440,
        viewportHeight: 900,
    });
    assert.equal(bottomRightMetrics.placement, "top");
    assert.ok(
        bottomRightMetrics.left + bottomRightMetrics.width <= 1440 - 8,
        "Popover right edge must not exceed viewportWidth - padding"
    );

    // 3. Medium mobile portrait viewport (340x580) -> automatically scales down to 'compact'
    const compactMobileMetrics = computeAdaptivePopoverMetrics({
        triggerRect: { top: 180, bottom: 220, left: 16, right: 324, width: 308, height: 40 },
        viewportWidth: 340,
        viewportHeight: 580,
    });
    assert.equal(compactMobileMetrics.scaleMode, "compact");
    assert.ok(compactMobileMetrics.width <= 340 - 16, "Width must fit inside mobile screen");
    assert.ok(compactMobileMetrics.left >= 8, "Left coordinate must respect viewport padding");

    // 4. Short landscape viewport (568x320) with trigger in vertical middle -> scales to 'ultra-compact' and uses 'viewport-fit'
    const landscapeMetrics = computeAdaptivePopoverMetrics({
        triggerRect: { top: 140, bottom: 180, left: 100, right: 320, width: 220, height: 40 },
        viewportWidth: 568,
        viewportHeight: 320,
    });
    assert.equal(landscapeMetrics.scaleMode, "ultra-compact");
    assert.equal(landscapeMetrics.placement, "viewport-fit");
    assert.ok(landscapeMetrics.top >= 8, "Top edge must stay inside viewport");
    assert.ok(
        landscapeMetrics.top + landscapeMetrics.maxHeight <= 320,
        "Bottom edge must stay inside viewport height"
    );
});
