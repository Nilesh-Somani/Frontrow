import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { formatPageTitle, APP_NAME, DEFAULT_TITLE } from "../src/hooks/usePageTitle.js";
import { getRouteDefaultTitle } from "../src/utils/routeTitles.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Page Title Architecture: formatPageTitle handles titles, fallbacks and deduplication", () => {
    assert.equal(APP_NAME, "Frontrow");
    assert.equal(DEFAULT_TITLE, "Frontrow - Online Event Booking");

    // Default/fallback cases
    assert.equal(formatPageTitle(""), DEFAULT_TITLE);
    assert.equal(formatPageTitle(null), DEFAULT_TITLE);
    assert.equal(formatPageTitle(undefined), DEFAULT_TITLE);
    assert.equal(formatPageTitle("   "), DEFAULT_TITLE);
    assert.equal(formatPageTitle("Home"), DEFAULT_TITLE);
    assert.equal(formatPageTitle("home"), DEFAULT_TITLE);
    assert.equal(formatPageTitle("Frontrow"), DEFAULT_TITLE);

    // Standard subpages
    assert.equal(formatPageTitle("Events"), "Events | Frontrow");
    assert.equal(formatPageTitle("My Bookings"), "My Bookings | Frontrow");
    assert.equal(formatPageTitle("Settings"), "Settings | Frontrow");
    assert.equal(formatPageTitle("Admin Dashboard"), "Admin Dashboard | Frontrow");

    // Dynamic database entity titles
    assert.equal(formatPageTitle("Tech Innovators Summit 2026"), "Tech Innovators Summit 2026 | Frontrow");
    assert.equal(formatPageTitle("Sarah Connor"), "Sarah Connor | Frontrow");

    // Avoid duplicate App Name suffix
    assert.equal(formatPageTitle("Events | Frontrow"), "Events | Frontrow");
    assert.equal(formatPageTitle("Special Frontrow"), "Special Frontrow");
});

test("Route Title Registry: getRouteDefaultTitle returns canonical titles for all app routes", () => {
    assert.equal(getRouteDefaultTitle("/"), "Frontrow - Online Event Booking");
    assert.equal(getRouteDefaultTitle("/events"), "Events");
    assert.equal(getRouteDefaultTitle("/events/detail/65f1a2b3c4d5e6f7a8b9c0d1"), "Event Details");
    assert.equal(getRouteDefaultTitle("/categories"), "Categories");
    assert.equal(getRouteDefaultTitle("/booking/65f1a2b3c4d5e6f7a8b9c0d1"), "Book Tickets");
    assert.equal(getRouteDefaultTitle("/mybookings"), "My Bookings");
    assert.equal(getRouteDefaultTitle("/profile"), "Profile");
    assert.equal(getRouteDefaultTitle("/profile/sarahconnor"), "User Profile");
    assert.equal(getRouteDefaultTitle("/settings"), "Settings");
    assert.equal(getRouteDefaultTitle("/auth"), "Sign In");
    assert.equal(getRouteDefaultTitle("/auth/signup"), "Sign Up");
    assert.equal(getRouteDefaultTitle("/auth/2fa"), "Two-Factor Verification");
    assert.equal(getRouteDefaultTitle("/organizer-application"), "Become an Organizer");
    assert.equal(getRouteDefaultTitle("/create-event"), "Create Event");
    assert.equal(getRouteDefaultTitle("/attendees"), "Attendee Management");
    assert.equal(getRouteDefaultTitle("/verify-ticket"), "Ticket Verifier");
    assert.equal(getRouteDefaultTitle("/admin/users"), "User Management");
    assert.equal(getRouteDefaultTitle("/admin/permissions"), "Permission Management");
    assert.equal(getRouteDefaultTitle("/admin/events"), "Event Management");
    assert.equal(getRouteDefaultTitle("/admin/applications"), "Organizer Applications");
    assert.equal(getRouteDefaultTitle("/admin/attendees"), "Attendee Oversight");
    assert.equal(getRouteDefaultTitle("/admin/error-logs"), "Error Logs");
    assert.equal(getRouteDefaultTitle("/admin/audit-logs"), "Audit Logs");
    assert.equal(getRouteDefaultTitle("/dashboard"), "Dashboard");
    assert.equal(getRouteDefaultTitle("/analytics"), "Analytics");
    assert.equal(getRouteDefaultTitle("/privacy"), "Privacy Policy");
    assert.equal(getRouteDefaultTitle("/terms"), "Terms of Service");
    assert.equal(getRouteDefaultTitle("/refund"), "Refund Policy");
    assert.equal(getRouteDefaultTitle("/about-project"), "About Project");
    assert.equal(getRouteDefaultTitle("/features"), "Features");
    assert.equal(getRouteDefaultTitle("/architecture"), "System Architecture");
    assert.equal(getRouteDefaultTitle("/unknown-route-xyz"), "Page Not Found");
});

test("Page Title Coverage: every view in client/src/pages implements usePageTitle", () => {
    const pagesDir = path.resolve(__dirname, "../src/pages");
    const files = fs.readdirSync(pagesDir).filter(f => f.endsWith(".jsx"));

    assert.ok(files.length >= 25, `Expected at least 25 page components, found ${files.length}`);

    for (const file of files) {
        if (file === "DashboardResolver.jsx") continue; // Resolver delegates to UserDashboard/OrganizerDashboard/AdminDashboard
        const content = fs.readFileSync(path.join(pagesDir, file), "utf-8");
        assert.ok(
            content.includes("usePageTitle") || content.includes("PageTitle"),
            `Page ${file} must integrate usePageTitle or PageTitle component`
        );
    }
});

test("Tooltip Architecture: Tooltip component provides portal, collision detection, and theme variants", () => {
    const tooltipUiPath = path.resolve(__dirname, "../src/ui/Tooltip.jsx");
    const tooltipCompPath = path.resolve(__dirname, "../src/components/Tooltip.jsx");

    assert.ok(fs.existsSync(tooltipUiPath), "client/src/ui/Tooltip.jsx must exist");
    assert.ok(fs.existsSync(tooltipCompPath), "client/src/components/Tooltip.jsx must exist");

    const content = fs.readFileSync(tooltipUiPath, "utf-8");

    // Portal rendering
    assert.ok(content.includes("createPortal"), "Tooltip must use createPortal into document.body");
    assert.ok(content.includes("document.body"), "Tooltip must mount to document.body");

    // Viewport collision and edge clamping
    assert.ok(content.includes("getBoundingClientRect"), "Tooltip must measure trigger coordinates");
    assert.ok(content.includes("viewportWidth") && content.includes("viewportHeight"), "Tooltip must be viewport-aware");
    assert.ok(content.includes("targetPlacement"), "Tooltip must support placement flipping upon collision");

    // Theme variants
    const requiredThemes = ["default", "dark", "light", "navbar", "footer", "admin", "settings", "event"];
    for (const theme of requiredThemes) {
        assert.ok(content.includes(`${theme}:`), `Tooltip must support '${theme}' variant`);
    }

    // Accessibility
    assert.ok(content.includes('role="tooltip"'), "Tooltip must have role='tooltip'");
    assert.ok(content.includes("aria-describedby"), "Tooltip must link trigger via aria-describedby");
    assert.ok(content.includes("Escape"), "Tooltip must dismiss on Escape key");

    // GlobalTooltip interceptor
    assert.ok(content.includes("export function GlobalTooltip"), "Tooltip.jsx must export GlobalTooltip");
    const appContent = fs.readFileSync(path.resolve(__dirname, "../src/App.jsx"), "utf-8");
    assert.ok(appContent.includes("<GlobalTooltip"), "App.jsx must mount GlobalTooltip globally");
});

test("No native tooltip title attributes or SVG <title> elements in client/src", () => {
    const srcDir = path.resolve(__dirname, "../src");
    const jsxFiles = [];

    function walkDir(dir) {
        const list = fs.readdirSync(dir);
        for (const file of list) {
            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
                walkDir(fullPath);
            } else if (file.endsWith(".jsx")) {
                jsxFiles.push(fullPath);
            }
        }
    }

    walkDir(srcDir);

    const svgTitleRegex = /<title>[\s\S]*?<\/title>/i;

    const findNativeTitleTags = (source) => {
        const nativeTags = new Set([
            "button", "a", "svg", "span", "div", "img", "i", "p",
            "circle", "path", "rect", "label", "h1", "h2", "h3", "h4",
            "td", "th", "li", "ul", "ol", "section", "article"
        ]);
        const matches = [];
        let i = 0;
        while (i < source.length) {
            if (source[i] === "<") {
                const tagMatch = source.slice(i + 1).match(/^([a-z][a-zA-Z0-9]*)(?=[\s/>])/);
                if (tagMatch) {
                    const tagName = tagMatch[1];
                    if (nativeTags.has(tagName)) {
                        let j = i + 1 + tagName.length;
                        let braceDepth = 0;
                        let quote = null;
                        while (j < source.length) {
                            const ch = source[j];
                            if (quote) {
                                if (ch === "\\" && j + 1 < source.length) {
                                    j += 2;
                                    continue;
                                }
                                if (ch === quote) quote = null;
                            } else {
                                if (ch === '"' || ch === "'" || ch === "`") {
                                    quote = ch;
                                } else if (ch === "{") {
                                    braceDepth++;
                                } else if (ch === "}") {
                                    braceDepth = Math.max(0, braceDepth - 1);
                                } else if (ch === ">" && braceDepth === 0) {
                                    break;
                                }
                            }
                            j++;
                        }
                        const tagSnippet = source.slice(i, j + 1);
                        if (/\btitle\s*=/.test(tagSnippet)) {
                            matches.push(tagSnippet);
                        }
                        i = j + 1;
                        continue;
                    }
                }
            }
            i++;
        }
        return matches;
    };

    for (const filePath of jsxFiles) {
        const fileContent = fs.readFileSync(filePath, "utf-8");
        const nativeTitleHits = findNativeTitleTags(fileContent);
        assert.equal(
            nativeTitleHits.length,
            0,
            `Disallowed native element title attribute in ${path.relative(srcDir, filePath)}: ${nativeTitleHits[0]}`
        );
        assert.ok(
            !svgTitleRegex.test(fileContent),
            `Disallowed SVG <title> native tooltip in ${path.relative(srcDir, filePath)}`
        );
    }
});
