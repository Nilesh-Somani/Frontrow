import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Home Page: All placeholder inputs and filter controls have explanatory Tooltips", () => {
    const homePath = path.resolve(__dirname, "../src/pages/Home.jsx");
    assert.ok(fs.existsSync(homePath), "Home.jsx must exist");
    const content = fs.readFileSync(homePath, "utf-8");

    // Must import and use the custom Tooltip component
    assert.ok(
        content.includes("Tooltip") && /import\s*\{[^}]*Tooltip[^}]*\}\s*from\s*["']\.\.\/ui["']/.test(content),
        "Home.jsx must import Tooltip from ui"
    );

    // 1. Search Keyword Tooltip
    assert.ok(
        content.includes("Search events by title, description, keywords, or tags"),
        "Home search input must have explanatory Tooltip"
    );

    // 2. Category Select Tooltip
    assert.ok(
        content.includes("Filter events by specific category or interest"),
        "Home category select must have explanatory Tooltip"
    );

    // 3. Location Input Tooltip
    assert.ok(
        content.includes("Filter events by city, state, or venue name"),
        "Home location input must have explanatory Tooltip"
    );

    // 4. DatePicker Tooltip
    assert.ok(
        content.includes("Filter events occurring on or after this date"),
        "Home date picker must have explanatory Tooltip"
    );

    // 5. Newsletter Input Tooltip & accessible label
    assert.ok(
        content.includes("Enter your email address to receive event announcements and updates"),
        "Home newsletter input must have explanatory Tooltip"
    );
    assert.ok(
        content.includes('aria-label="Email address for newsletter"'),
        "Home newsletter input must have accessible aria-label"
    );
});

test("Home Page: Theme compatibility across all sections, cards, and text", () => {
    const homePath = path.resolve(__dirname, "../src/pages/Home.jsx");
    const content = fs.readFileSync(homePath, "utf-8");

    // Root background and text
    assert.ok(
        content.includes("dark:bg-gray-900") && content.includes("dark:text-gray-100"),
        "Home page root must support light and dark theme background and text"
    );

    // Search Card
    assert.ok(
        content.includes("dark:bg-gray-800") && content.includes("dark:border-gray-700"),
        "Hero search card must have dark background and dark border"
    );

    // Sections
    assert.ok(
        content.includes("dark:bg-gray-850"),
        "Home sections must use dark:bg-gray-850 for alternate section surfaces"
    );

    // Categories
    assert.ok(
        content.includes("dark:bg-purple-900/50") && content.includes("dark:text-purple-300"),
        "Category items must have dark theme tokens"
    );

    // Featured Events Card
    assert.ok(
        content.includes("dark:bg-gray-750") || content.includes("dark:bg-gray-800"),
        "Featured events card must have dark background"
    );

    // Newsletter input and button
    assert.ok(
        content.includes("dark:bg-gray-900") && content.includes("dark:bg-purple-950"),
        "Newsletter input and button must have dark theme classes"
    );
});

test("Theme System: index.css defines --color-gray-750 and --color-gray-850 in @theme", () => {
    const cssPath = path.resolve(__dirname, "../src/index.css");
    const content = fs.readFileSync(cssPath, "utf-8");

    assert.ok(
        content.includes("--color-gray-750"),
        "index.css @theme must define --color-gray-750"
    );
    assert.ok(
        content.includes("--color-gray-850"),
        "index.css @theme must define --color-gray-850"
    );
});

test("Home Page: Stay Updated section persists email in DB and adapts for signed-in users", () => {
    const homePath = path.resolve(__dirname, "../src/pages/Home.jsx");
    const modelPath = path.resolve(__dirname, "../../server/src/models/NewsletterSubscriber.js");
    const content = fs.readFileSync(homePath, "utf-8");

    assert.ok(fs.existsSync(modelPath), "NewsletterSubscriber MongoDB model must exist");
    assert.ok(
        content.includes("/notifications/newsletter/subscribe"),
        "Home.jsx must persist newsletter email subscriptions to backend API"
    );
    assert.ok(
        content.includes("authUser?.email"),
        "Home.jsx must automatically pre-populate email from signed-in user"
    );
    assert.ok(
        content.includes("Manage Notification Preferences"),
        "Home.jsx must replace redundant input with status card when signed-in user is already subscribed"
    );
});

