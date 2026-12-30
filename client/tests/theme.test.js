/* global global */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    THEMES,
    DEFAULT_THEME,
    resolveEffectiveTheme,
    applyTheme,
    getActiveThemePreference,
} from "../src/utils/theme.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Theme System: THEMES array and DEFAULT_THEME constants", () => {
    assert.equal(DEFAULT_THEME, "system");
    assert.equal(THEMES.length, 3);
    assert.deepEqual(THEMES, ["light", "dark", "system"]);
});

test("Theme System: resolveEffectiveTheme resolves explicit and system preferences", () => {
    assert.equal(resolveEffectiveTheme("light"), "light");
    assert.equal(resolveEffectiveTheme("dark"), "dark");

    // In Node.js environment without window.matchMedia, system falls back to light
    const effectiveSystem = resolveEffectiveTheme("system");
    assert.ok(effectiveSystem === "light" || effectiveSystem === "dark");

    // Unknown or invalid preference falls back to light
    assert.equal(resolveEffectiveTheme("invalid-theme"), "light");
    assert.equal(resolveEffectiveTheme(null), "light");
    assert.equal(resolveEffectiveTheme(undefined), "light");
});

test("Theme System: applyTheme applies .dark class and data-theme attribute on root and body", () => {
    // Setup mock DOM elements
    const createMockElement = () => {
        const classes = new Set();
        const attrs = new Map();
        return {
            classList: {
                add: (c) => classes.add(c),
                remove: (c) => classes.delete(c),
                contains: (c) => classes.has(c),
            },
            setAttribute: (k, v) => attrs.set(k, v),
            getAttribute: (k) => attrs.get(k),
            style: {},
        };
    };

    const mockRoot = createMockElement();
    const mockBody = createMockElement();

    global.document = {
        documentElement: mockRoot,
        body: mockBody,
        querySelector: () => null,
    };

    try {
        // Test dark mode
        const appliedDark = applyTheme("dark");
        assert.equal(appliedDark, "dark");
        assert.equal(getActiveThemePreference(), "dark");
        assert.ok(mockRoot.classList.contains("dark"));
        assert.ok(mockBody.classList.contains("dark"));
        assert.equal(mockRoot.getAttribute("data-theme"), "dark");
        assert.equal(mockBody.getAttribute("data-theme"), "dark");

        // Test light mode
        const appliedLight = applyTheme("light");
        assert.equal(appliedLight, "light");
        assert.equal(getActiveThemePreference(), "light");
        assert.ok(!mockRoot.classList.contains("dark"));
        assert.ok(!mockBody.classList.contains("dark"));
        assert.equal(mockRoot.getAttribute("data-theme"), "light");
        assert.equal(mockBody.getAttribute("data-theme"), "light");

        // Test system mode
        applyTheme("system");
        assert.equal(getActiveThemePreference(), "system");
    } finally {
        delete global.document;
    }
});

test("Theme System: resolution priority (Auth User > Guest Preferences > DEFAULT_THEME)", () => {
    const resolvePriorityTheme = (authUser, guestStorage) => {
        const authTheme = authUser?.settings?.preferences?.theme;
        let guestTheme = null;
        if (guestStorage) {
            try {
                const parsed = JSON.parse(guestStorage);
                if (parsed && typeof parsed.theme === "string") {
                    guestTheme = parsed.theme;
                }
            } catch {
                guestTheme = null;
            }
        }
        return authTheme || guestTheme || DEFAULT_THEME;
    };

    // 1. Authenticated user preference has absolute priority
    const authDark = { settings: { preferences: { theme: "dark" } } };
    assert.equal(resolvePriorityTheme(authDark, JSON.stringify({ theme: "light" })), "dark");

    const authLight = { settings: { preferences: { theme: "light" } } };
    assert.equal(resolvePriorityTheme(authLight, JSON.stringify({ theme: "dark" })), "light");

    // 2. Unauthenticated user falls back to guest preferences
    assert.equal(resolvePriorityTheme(null, JSON.stringify({ theme: "dark" })), "dark");
    assert.equal(resolvePriorityTheme(null, JSON.stringify({ theme: "light" })), "light");

    // 3. Fallback to default "system" when guest has no theme or corrupted data
    assert.equal(resolvePriorityTheme(null, null), "system");
    assert.equal(resolvePriorityTheme(null, "{ invalid json"), "system");
});

test("Theme Invariants: index.html contains early flash-prevention script with sessionStorage + cookie parity", () => {
    const htmlPath = path.resolve(__dirname, "../index.html");
    const htmlContent = fs.readFileSync(htmlPath, "utf-8");

    // Must check theme before render in <head> using sessionStorage + eh_guest_prefs cookie (never localStorage)
    assert.ok(htmlContent.includes("data-theme"), "index.html must set data-theme before render");
    assert.ok(htmlContent.includes("sessionStorage"), "index.html must read theme from sessionStorage");
    assert.ok(htmlContent.includes("authUser"), "index.html must check authUser in sessionStorage");
    assert.ok(htmlContent.includes("guestPreferences"), "index.html must read guestPreferences");
    assert.ok(htmlContent.includes("eh_guest_prefs"), "index.html must fall back to eh_guest_prefs cookie");
    assert.ok(!htmlContent.includes("localStorage"), "index.html must NOT read purged localStorage");
    assert.ok(htmlContent.includes("classList.add('dark')"), "index.html must apply .dark class");
    assert.ok(htmlContent.includes('meta[name="theme-color"]'), "index.html pre-paint script must sync theme-color meta tag");
});

test("Theme Invariants: index.css specifies semantic tokens and dark variant", () => {
    const cssPath = path.resolve(__dirname, "../src/index.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");

    // Check custom variant
    assert.ok(cssContent.includes("@custom-variant dark"), "index.css must define @custom-variant dark");

    // Check root and dark tokens
    assert.ok(cssContent.includes("--color-background:"), "index.css must define --color-background");
    assert.ok(cssContent.includes("--color-surface:"), "index.css must define --color-surface");
    assert.ok(cssContent.includes("--color-text-primary:"), "index.css must define --color-text-primary");
    assert.ok(cssContent.includes(".dark"), "index.css must have .dark token definitions");
});
