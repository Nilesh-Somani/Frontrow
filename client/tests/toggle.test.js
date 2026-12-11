import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.resolve(__dirname, "../src");

test("Toggle Architecture: Toggle.jsx enforces shrink-0, symmetric geometry, accessibility, and conditional wrapper", () => {
    const togglePath = path.join(clientSrc, "ui/Toggle.jsx");
    assert.ok(fs.existsSync(togglePath), "Toggle.jsx must exist in client/src/ui");

    const content = fs.readFileSync(togglePath, "utf-8");

    // Required props
    for (const prop of ["label", "description", "checked", "onChange", "disabled", "size", "ariaLabel", "id", "className"]) {
        assert.ok(content.includes(prop), `Toggle.jsx must support '${prop}' prop`);
    }

    // Prevent flexbox compression and enforce box-border
    assert.ok(content.includes("shrink-0"), "Toggle switch button must include shrink-0");
    assert.ok(content.includes("box-border"), "Toggle switch button must include box-border");

    // Accessibility attributes
    assert.ok(content.includes('role="switch"'), "Toggle switch button must set role=\"switch\"");
    assert.ok(content.includes("aria-checked={isChecked}"), "Toggle switch button must bind aria-checked");
    assert.ok(content.includes("aria-label="), "Toggle switch button must support aria-label");
    assert.ok(content.includes("focus-visible:ring-2"), "Toggle switch button must include focus-visible ring");

    // Symmetric track and thumb geometry for md and sm
    assert.ok(
        content.includes("h-6 w-11 p-0.5") &&
            content.includes("h-5 w-5") &&
            content.includes("translate-x-5"),
        "Toggle 'md' size must use symmetric h-6 w-11 p-0.5 track, h-5 w-5 thumb, translate-x-5"
    );
    assert.ok(
        content.includes("h-5 w-9 p-0.5") &&
            content.includes("h-4 w-4") &&
            content.includes("translate-x-4"),
        "Toggle 'sm' size must use symmetric h-5 w-9 p-0.5 track, h-4 w-4 thumb, translate-x-4"
    );
    assert.ok(content.includes("translate-x-0"), "Toggle unchecked thumb must align with translate-x-0");

    // High-contrast track colors
    assert.ok(content.includes("bg-purple-600"), "Toggle checked track must use bg-purple-600");
    assert.ok(content.includes("bg-gray-300 dark:bg-gray-600"), "Toggle unchecked track must use high-contrast bg-gray-300 dark:bg-gray-600");

    // Standalone vs labeled layout
    assert.ok(
        content.includes("if (!hasText)") && content.includes("return switchButton"),
        "Toggle must render only the button when both label and description are omitted"
    );
    assert.ok(
        content.includes("flex items-center justify-between gap-4 w-full") &&
            content.includes("min-w-0 flex-1"),
        "Toggle labeled layout must use gap-4 w-full and min-w-0 flex-1 for text wrapping"
    );
});

test("Toggle Wrappers: Switch.jsx and PermissionToggle.jsx delegate cleanly to global Toggle", () => {
    const switchContent = fs.readFileSync(path.join(clientSrc, "ui/Switch.jsx"), "utf-8");
    assert.ok(switchContent.includes('import Toggle from "./Toggle"'), "Switch.jsx must import Toggle");
    assert.ok(switchContent.includes("<Toggle"), "Switch.jsx must render Toggle");

    const permToggleContent = fs.readFileSync(path.join(clientSrc, "components/PermissionToggle.jsx"), "utf-8");
    assert.ok(permToggleContent.includes('import Toggle from "../ui/Toggle"'), "PermissionToggle.jsx must import global Toggle");
    assert.ok(permToggleContent.includes("<Toggle"), "PermissionToggle.jsx must delegate to global Toggle");
    assert.ok(!permToggleContent.includes("<button"), "PermissionToggle.jsx must not reimplement a custom <button>");
});

test("Standardized Toggles: No custom pill-switch duplicates remain in DetailsTab or toggle containers", () => {
    const detailsTab = fs.readFileSync(path.join(clientSrc, "components/events/DetailsTab.jsx"), "utf-8");
    assert.ok(detailsTab.includes("<Toggle"), "DetailsTab.jsx must use global Toggle for waitlist switch");
    assert.ok(!detailsTab.includes("translate-x-6"), "DetailsTab.jsx must not keep hardcoded pill switch markup");

    const notificationSection = fs.readFileSync(path.join(clientSrc, "sections/UserSettings/NotificationSection.jsx"), "utf-8");
    assert.ok(
        notificationSection.includes("flex items-center justify-between gap-4") &&
            notificationSection.includes("min-w-0 flex-1"),
        "NotificationSection master toggle row must use gap-4 and min-w-0 flex-1"
    );

    const adminPerms = fs.readFileSync(path.join(clientSrc, "pages/AdminPermissionManagement.jsx"), "utf-8");
    assert.ok(adminPerms.includes("min-w-0 flex-1"), "AdminPermissionManagement permission cards must use min-w-0 flex-1");

    const adminUsers = fs.readFileSync(path.join(clientSrc, "pages/AdminUserManagement.jsx"), "utf-8");
    assert.ok(adminUsers.includes("min-w-0 flex-1"), "AdminUserManagement permission items must use min-w-0 flex-1");
});
