import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Scrolling & Overscroll: index.html has complete root background and theme-color", () => {
    const htmlPath = path.resolve(__dirname, "../index.html");
    assert.ok(fs.existsSync(htmlPath), "index.html must exist");

    const content = fs.readFileSync(htmlPath, "utf-8");

    // 1. Theme color meta tag matches application background #f9fafb
    assert.ok(
        content.includes('<meta name="theme-color" content="#f9fafb" />') ||
        content.includes('<meta name="theme-color" content="#f9fafb">'),
        "index.html must include meta theme-color #f9fafb for mobile browser overscroll chrome"
    );

    // 2. html tag has inline background
    assert.ok(
        content.includes("background-color: #f9fafb"),
        "index.html must include inline background-color: #f9fafb for instant canvas coverage"
    );
});

test("Scrolling & Overscroll: index.css locks overscroll on html and prevents horizontal overflow without breaking mouse wheel", () => {
    const cssPath = path.resolve(__dirname, "../src/index.css");
    assert.ok(fs.existsSync(cssPath), "index.css must exist");

    const content = fs.readFileSync(cssPath, "utf-8");

    // 1. overscroll-behavior: none on html covers baseline boundary protection without trapping body wheel events
    assert.ok(
        content.includes("overscroll-behavior: none"),
        "index.css must include overscroll-behavior: none on html to prevent rubber-band bounce"
    );

    // 2. overflow-x: clip prevents horizontal document scrolling without breaking sticky or mouse wheel
    assert.ok(
        content.includes("overflow-x: clip"),
        "index.css must use overflow-x: clip to cleanly stop horizontal overflow"
    );

    // 3. body must NOT have overflow-y: auto (which creates a nested scroll container and breaks mouse wheel)
    assert.ok(
        !content.includes("overflow-y: auto"),
        "index.css must NOT set overflow-y: auto on body (breaks mouse wheel scrolling)"
    );

    // 4. background-color coverage
    assert.ok(
        content.includes("background-color: #f9fafb"),
        "index.css must ensure background-color: #f9fafb is applied to html, body, and #root"
    );

    // 5. REGRESSION INVARIANT: overscroll-behavior-y must NOT be auto (causes rubber-band boundary bounce)
    assert.ok(
        !content.includes("overscroll-behavior-y: auto"),
        "index.css must NOT set overscroll-behavior-y: auto (re-exposes browser default canvas background on overscroll)"
    );

    // 6. overscroll-behavior-y: none locks top & bottom overscroll bounce
    assert.ok(
        content.includes("overscroll-behavior-y: none"),
        "index.css must explicitly enforce overscroll-behavior-y: none on root elements"
    );

    // 7. overscroll-behavior-x: auto preserves native trackpad and touch Back/Forward gestures
    assert.ok(
        content.includes("overscroll-behavior-x: auto"),
        "index.css must preserve overscroll-behavior-x: auto for browser native navigation gestures"
    );

    // 8. Dynamic theme support for root canvas background continuity
    assert.ok(
        content.includes("--bg-app"),
        "index.css must define --bg-app variable for dynamic Light/Dark overscroll background matching"
    );

    // 9. Root application shell container invariant
    assert.ok(
        content.includes("#root > div"),
        "index.css must ensure application shell inside #root shares the root background invariant"
    );
});

test("Scrolling & Overscroll: MainLayout constrains container widths to prevent horizontal blowout", () => {
    const layoutPath = path.resolve(__dirname, "../src/layouts/MainLayout.jsx");
    assert.ok(fs.existsSync(layoutPath), "MainLayout.jsx must exist");

    const content = fs.readFileSync(layoutPath, "utf-8");

    assert.ok(
        content.includes("max-w-full"),
        "MainLayout must include max-w-full to prevent flex children from expanding viewport"
    );
    assert.ok(
        content.includes("min-w-0"),
        "MainLayout must include min-w-0 on flex content wrapper to prevent auto min-width expansion"
    );
});

test("Internal Scrolling: Settings sidebar only scrolls when content genuinely exceeds available height", () => {
    const sidebarPath = path.resolve(__dirname, "../src/sections/UserSettings/Sidebar.jsx");
    const content = fs.readFileSync(sidebarPath, "utf-8");

    // 1. Must use full available viewport space below sticky top-24 (not arbitrary 200px constriction)
    assert.ok(
        content.includes("max-h-[calc(100dvh-7.5rem)]") || content.includes("max-h-[calc(100vh-7.5rem)]"),
        "Settings sidebar must scale relative to available height below top-24 without arbitrary 200px cut"
    );

    // 2. Must not place phantom padding-bottom inside the scroll container
    assert.ok(
        !content.includes("overflow-y-auto pb-6"),
        "Settings sidebar must not include pb-6 on overflow-y-auto container which forces phantom scroll"
    );
});

test("Internal Scrolling: Navbar profile dropdown links area does not scroll when all links fit", () => {
    const navbarPath = path.resolve(__dirname, "../src/components/Navbar.jsx");
    const content = fs.readFileSync(navbarPath, "utf-8");

    // 1. Must use min-h-0 flex-auto rather than flex-1 with 0% basis that collapses container and forces scroll
    assert.ok(
        content.includes("min-h-0 flex-auto"),
        "Profile dropdown links must use min-h-0 flex-auto for natural sizing when links fit"
    );

    // 2. Must not have overscroll-contain on dropdown links (which blocks mouse wheel from scrolling page)
    const linksDivMatch = content.match(/ref=\{dropdownLinksRef\}[\s\S]*?className="([^"]+)"/);
    assert.ok(linksDivMatch, "dropdownLinksRef container must be found");
    assert.ok(
        !linksDivMatch[1].includes("overscroll-contain"),
        "dropdownLinksRef must not have overscroll-contain to allow mouse wheel to bubble to page"
    );

    // 3. Must maintain viewport-safe max-height on the dropdown container
    assert.ok(
        content.includes("dropdownPosition.maxHeight"),
        "Dropdown container must maintain responsive viewport-safe maxHeight"
    );
});

test("Internal Scrolling: Dropdown popup list sizes naturally for short lists without unnecessary scrolling", () => {
    const dropdownPath = path.resolve(__dirname, "../src/components/Dropdown.jsx");
    const content = fs.readFileSync(dropdownPath, "utf-8");

    // 1. Must use min-h-0 flex-auto on list container
    assert.ok(
        content.includes("min-h-0 flex-auto"),
        "Dropdown list container must use min-h-0 flex-auto so short lists do not scroll"
    );
});

