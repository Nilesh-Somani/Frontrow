/* global global */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { escapeCsvCell, buildCsvContent } from "../src/utils/csv.js";
import {
    notifyOverlayOpened,
    notifyOverlayClosed,
    closeAllOverlays,
} from "../src/utils/overlayCoordinator.js";
import { prefersReducedMotion, getScrollBehavior } from "../src/utils/scroll.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.resolve(__dirname, "../src");

test("CSV Formula-Injection Neutralization & RFC-4180 Quoting", () => {
    assert.equal(escapeCsvCell("=CMD('calc')"), "'=CMD('calc')");
    assert.equal(escapeCsvCell("+1+1"), "'+1+1");
    assert.equal(escapeCsvCell("-10+2"), "'-10+2");
    assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
    assert.equal(escapeCsvCell("\t=1"), "'\t=1");
    assert.equal(escapeCsvCell("\r=1"), `"'` + `\r=1"`);
    assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
    assert.equal(escapeCsvCell("=A1,B1"), `"'=A1,B1"`);
    assert.equal(escapeCsvCell(null), "");
    assert.equal(escapeCsvCell(42), "42");

    const csv = buildCsvContent([
        ["Name", "Formula"],
        ['Alice, "Jr."', "=HYPERLINK()"],
    ]);
    assert.equal(csv, 'Name,Formula\r\n"Alice, ""Jr.""",\'=HYPERLINK()');

    const attendeesPage = fs.readFileSync(path.join(clientSrc, "pages/OrganizerAttendees.jsx"), "utf-8");
    const analyticsPage = fs.readFileSync(path.join(clientSrc, "pages/Analytics.jsx"), "utf-8");
    assert.ok(attendeesPage.includes("buildCsvContent"), "OrganizerAttendees must use shared CSV helper");
    assert.ok(analyticsPage.includes("buildCsvContent"), "Analytics must use shared CSV helper");
});

test("Overlay Coordinator: enforces mutual exclusion across floating overlays", () => {
    closeAllOverlays();
    const closed = [];
    notifyOverlayOpened("dropdown-1", () => closed.push("dropdown-1"));
    notifyOverlayOpened("datepicker-1", () => closed.push("datepicker-1"));
    assert.deepEqual(closed, ["dropdown-1"]);

    notifyOverlayOpened("tooltip-1", () => closed.push("tooltip-1"));
    assert.deepEqual(closed, ["dropdown-1", "datepicker-1"]);

    notifyOverlayClosed("tooltip-1");
    closeAllOverlays();
    assert.deepEqual(closed, ["dropdown-1", "datepicker-1"]);
});

test("Reduced Motion: scroll.js and index.css honor prefers-reduced-motion", () => {
    const prevWindow = global.window;
    try {
        global.window = {
            matchMedia: (q) => ({
                matches: q.includes("prefers-reduced-motion"),
            }),
        };
        assert.equal(prefersReducedMotion(), true);
        assert.equal(getScrollBehavior("smooth"), "auto");
        assert.equal(getScrollBehavior("instant"), "instant");

        global.window = {
            matchMedia: () => ({ matches: false }),
        };
        assert.equal(prefersReducedMotion(), false);
        assert.equal(getScrollBehavior("smooth"), "smooth");
    } finally {
        if (prevWindow === undefined) delete global.window;
        else global.window = prevWindow;
    }

    const css = fs.readFileSync(path.join(clientSrc, "index.css"), "utf-8");
    assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"), "index.css must define reduced-motion media query");
    assert.ok(css.includes("scrollbar-width: thin"), "index.css must define standard scrollbar-width");
    assert.ok(css.includes("scrollbar-color:"), "index.css must define standard scrollbar-color");
});

test("A11y Landmarks: Layouts provide skip link + #main-content and zero nested <main> tags exist", () => {
    for (const layout of ["MainLayout.jsx", "AuthLayout.jsx", "ErrorLayout.jsx"]) {
        const content = fs.readFileSync(path.join(clientSrc, "layouts", layout), "utf-8");
        assert.ok(content.includes('href="#main-content"'), `${layout} must include skip-to-content link`);
        assert.ok(content.includes('id="main-content"'), `${layout} must include #main-content landmark`);
        assert.ok(content.includes("tabIndex={-1}"), `${layout} main landmark must have tabIndex={-1}`);
    }

    const pagesDir = path.join(clientSrc, "pages");
    for (const file of fs.readdirSync(pagesDir).filter((f) => f.endsWith(".jsx"))) {
        const content = fs.readFileSync(path.join(pagesDir, file), "utf-8");
        assert.ok(!/<main[\s>]/.test(content), `${file} must not render a nested <main> landmark`);
    }

    const dataLayout = fs.readFileSync(path.join(clientSrc, "layouts/DataManagementLayout.jsx"), "utf-8");
    assert.ok(!/<main[\s>]/.test(dataLayout), "DataManagementLayout must not render a nested <main> landmark");
});

test("UI Polish & Bug Fixes: AdminEventManagement brokenImages URL key, EventDetails Modal lightbox & description clamp, Analytics ARIA & 100dvh", () => {
    const adminEvents = fs.readFileSync(path.join(clientSrc, "pages/AdminEventManagement.jsx"), "utf-8");
    assert.ok(!adminEvents.includes("preview_${previewEvent._id}"), "AdminEventManagement must key brokenImages by URL");
    assert.ok(adminEvents.includes("brokenImages[previewBannerUrl]"), "AdminEventManagement must key preview brokenImages by previewBannerUrl");

    const eventDetails = fs.readFileSync(path.join(clientSrc, "pages/EventDetails.jsx"), "utf-8");
    assert.ok(eventDetails.includes("isDescriptionExpanded"), "EventDetails must support collapsing/expanding long descriptions");
    assert.ok(eventDetails.includes("Show more") && eventDetails.includes("Show less"), "EventDetails must render Show more / Show less toggle");
    assert.ok(!eventDetails.includes('max-h-[90vh]'), "EventDetails must replace bespoke 90vh lightbox with shared Modal");

    const analytics = fs.readFileSync(path.join(clientSrc, "pages/Analytics.jsx"), "utf-8");
    assert.ok(!analytics.includes("100vh"), "Analytics must use 100dvh rather than 100vh");
    assert.ok(analytics.includes('role="img"'), "Analytics chart bars must expose role='img'");

    const tooltip = fs.readFileSync(path.join(clientSrc, "ui/Tooltip.jsx"), "utf-8");
    assert.ok(tooltip.includes("data-input-modality"), "Tooltip must track data-input-modality");
    assert.ok(tooltip.includes("(hover: hover) and (pointer: fine)"), "Tooltip must gate hover by fine pointer");

    const select = fs.readFileSync(path.join(clientSrc, "ui/Select.jsx"), "utf-8");
    assert.ok(select.includes('searchable = "auto"'), "Select.jsx searchable default must be 'auto'");
});
