import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Modal: Component file exists and includes viewport bounding constraints", () => {
    const modalPath = path.resolve(__dirname, "../src/ui/Modal.jsx");
    assert.ok(fs.existsSync(modalPath), "Modal.jsx should exist in src/ui");

    const content = fs.readFileSync(modalPath, "utf-8");

    // 1. Viewport max-height constraint relative to 100dvh
    assert.ok(
        content.includes("100dvh"),
        "Modal must constrain height relative to 100dvh to prevent overflowing screen"
    );

    // 2. Safe padding for mobile and desktop viewports
    assert.ok(
        content.includes("p-3") || content.includes("p-4"),
        "Modal overlay must have safe viewport padding"
    );

    // 3. Scrollable internal body with min-h-0 for flex child overflow
    assert.ok(
        content.includes("overflow-y-auto") && content.includes("min-h-0"),
        "Modal body must use min-h-0 and overflow-y-auto for internal scrolling"
    );

    // 4. Background scroll locking
    assert.ok(
        content.includes("lockScroll") && content.includes("unlockScroll"),
        "Modal must lock body scroll on open and restore on close"
    );

    // 5. Portaled to document.body
    assert.ok(
        content.includes("createPortal"),
        "Modal must render via createPortal to prevent parent clipping"
    );

    // 6. Escape key handler
    assert.ok(
        content.includes("Escape"),
        "Modal must handle Escape key for accessibility"
    );
});

test("ConfirmDialog: Built upon shared Modal with sticky header and footer", () => {
    const dialogPath = path.resolve(__dirname, "../src/ui/ConfirmDialog.jsx");
    assert.ok(fs.existsSync(dialogPath), "ConfirmDialog.jsx should exist in src/ui");

    const content = fs.readFileSync(dialogPath, "utf-8");

    // Must import and use Modal
    assert.ok(
        content.includes('import Modal from "./Modal"') || content.includes("import Modal from './Modal'"),
        "ConfirmDialog must utilize the shared Modal component"
    );

    // Must support standard variants
    assert.ok(content.includes("danger"), "ConfirmDialog must support danger variant");
    assert.ok(content.includes("warning"), "ConfirmDialog must support warning variant");
    assert.ok(content.includes("confirmation"), "ConfirmDialog must support confirmation variant");
});

test("SecuritySection: 2FA setup and verification popup uses shared Modal and responsive QR", () => {
    const securityPath = path.resolve(__dirname, "../src/sections/UserSettings/SecuritySection.jsx");
    assert.ok(fs.existsSync(securityPath), "SecuritySection.jsx should exist");

    const content = fs.readFileSync(securityPath, "utf-8");

    // Must import Modal
    assert.ok(
        content.includes("Modal"),
        "SecuritySection must import Modal from ui"
    );

    // QR code must be responsive (not fixed large dimensions)
    assert.ok(
        content.includes("w-36") || content.includes("sm:w-44"),
        "2FA QR code must scale down with responsive classes"
    );

    // Must have manual key with wrap protection
    assert.ok(
        content.includes("break-all"),
        "Manual entry secret key must have break-all to prevent horizontal overflow"
    );
});

test("Modal: Keyboard handling and typing stability inside editable fields", () => {
    const modalPath = path.resolve(__dirname, "../src/ui/Modal.jsx");
    const content = fs.readFileSync(modalPath, "utf-8");

    // 1. Ref-stabilized callbacks to prevent effect re-execution during typing/state changes
    assert.ok(
        content.includes("onCloseRef") && content.includes("hasAutoFocusedRef"),
        "Modal must use refs to prevent re-running focus logic on parent re-renders while typing"
    );

    // 2. Autofocus does NOT prioritize Close button over inputs
    assert.ok(
        content.includes("contentInput") || content.includes("input:not([disabled])"),
        "Modal autofocus must prioritize form inputs over the close button"
    );

    // 3. Guards typing in editable fields (input, textarea, etc.)
    assert.ok(
        content.includes("isEditable"),
        "Modal must check if event target is an editable field to avoid intercepting character keys"
    );

    // 4. Focus trapping strictly restricted to Tab
    assert.ok(
        content.includes('e.key === "Tab"'),
        "Modal focus trap must only intercept Tab key"
    );

    // 5. Close button has accessible attributes and data tag
    assert.ok(
        content.includes('data-modal-close="true"') && content.includes('aria-label="Close dialog"'),
        "Modal close button must have data-modal-close and accessible aria-label"
    );
});

test("Modal: Stacked modal queue, defaultPrevented Escape precedence, and wheel/touchmove containment", () => {
    const modalPath = path.resolve(__dirname, "../src/ui/Modal.jsx");
    const content = fs.readFileSync(modalPath, "utf-8");

    assert.ok(
        content.includes("modalStack") && content.includes("isTopmostModal"),
        "Modal must track a module-level modalStack and isolate Escape/Tab to topmost modal"
    );
    assert.ok(
        content.includes("e.defaultPrevented"),
        "Modal Escape handler must exit early when e.defaultPrevented is true"
    );
    assert.ok(
        content.includes('data-modal-scroll="true"') &&
            content.includes('data-dialog-portal="true"') &&
            content.includes("textarea, .console-log, .table-wrap"),
        "Modal wheel/touchmove containment must exempt modal scroll, portaled menus, and nested scrollables"
    );
    assert.ok(
        content.includes("canElementScrollX") && content.includes("scrollWidth"),
        "Modal wheel/touchmove containment must support horizontally scrollable tables"
    );
});
