import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Dropdown Architecture: Select.jsx and RoundedDropdown wrap shared Dropdown", () => {
    const selectPath = path.resolve(__dirname, "../src/ui/Select.jsx");
    const roundedPath = path.resolve(__dirname, "../src/components/events/ui/RoundedDropdown.jsx");
    const dropdownPath = path.resolve(__dirname, "../src/components/Dropdown.jsx");

    assert.ok(fs.existsSync(selectPath), "Select.jsx must exist");
    assert.ok(fs.existsSync(roundedPath), "RoundedDropdown.jsx must exist");
    assert.ok(fs.existsSync(dropdownPath), "Dropdown.jsx must exist");

    const selectContent = fs.readFileSync(selectPath, "utf-8");
    const roundedContent = fs.readFileSync(roundedPath, "utf-8");

    // Must import and use shared Dropdown
    assert.ok(selectContent.includes("Dropdown"), "Select.jsx must be backed by shared Dropdown");
    assert.ok(roundedContent.includes("Dropdown"), "RoundedDropdown.jsx must re-export shared Dropdown");

    // Zero native <select> and <option> tags in Select.jsx
    assert.ok(!selectContent.includes("<select"), "Select.jsx must not contain native <select>");
    assert.ok(!selectContent.includes("<option"), "Select.jsx must not contain native <option>");
});

test("No native select/option in codebase", () => {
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
        assert.ok(
            !content.includes("<select\n") && !content.includes("<select ") && !content.includes("<select>"),
            `File ${filePath} must not contain native <select>`
        );
        assert.ok(
            !content.includes("<option\n") && !content.includes("<option ") && !content.includes("<option>"),
            `File ${filePath} must not contain native <option>`
        );
    }
});

test("Dropdown Architecture: Contains comprehensive variants, collision detection, and keyboard navigation", () => {
    const dropdownPath = path.resolve(__dirname, "../src/components/Dropdown.jsx");
    const content = fs.readFileSync(dropdownPath, "utf-8");

    // Theme variants
    assert.ok(content.includes("VARIANTS"), "Must define cohesive theme VARIANTS");
    assert.ok(content.includes("form:"), "Must include 'form' variant");
    assert.ok(content.includes("filter:"), "Must include 'filter' variant");
    assert.ok(content.includes("admin:"), "Must include 'admin' variant");
    assert.ok(content.includes("footer:"), "Must include 'footer' variant");
    assert.ok(content.includes("hero:"), "Must include 'hero' variant");
    assert.ok(content.includes("ticket:"), "Must include 'ticket' variant");

    // Viewport-aware collision detection
    assert.ok(content.includes("getBoundingClientRect"), "Must check trigger rect for collision detection");
    assert.ok(content.includes("spaceBelow"), "Must calculate space below");
    assert.ok(content.includes("spaceAbove"), "Must calculate space above");

    // Keyboard navigation
    assert.ok(content.includes("ArrowDown"), "Must handle ArrowDown key");
    assert.ok(content.includes("ArrowUp"), "Must handle ArrowUp key");
    assert.ok(content.includes("Escape"), "Must handle Escape key");
    assert.ok(content.includes("Enter"), "Must handle Enter key");
    assert.ok(content.includes("Home"), "Must handle Home key");
    assert.ok(content.includes("End"), "Must handle End key");
    assert.ok(content.includes("getNextEnabledIndex"), "Must skip disabled options");
    assert.ok(content.includes("scrollIntoView"), "Must auto scroll highlighted item into view");
    assert.ok(content.includes("preventScroll: true"), "Must restore focus without page scroll");

    // Deduplication logic against duplicate All
    assert.ok(content.includes("normalizeAndDeduplicateOptions"), "Must include deduplication logic against duplicate All");

    // Centralized search threshold & automatic search
    assert.ok(content.includes("SEARCH_THRESHOLD = 20"), "Must define SEARCH_THRESHOLD = 20");
    assert.ok(content.includes('searchable = "auto"'), "searchable must default to 'auto'");
    assert.ok(content.includes("isSearchable"), "Must calculate isSearchable based on threshold or caller override");

    // Validation + overlay coordinator + portal markers
    assert.ok(content.includes("FormFieldError"), "Dropdown must render FormFieldError");
    assert.ok(content.includes('data-custom-field="dropdown"'), "Dropdown must expose data-custom-field for validateFormElement");
    assert.ok(content.includes('data-dialog-portal="true"'), "Dropdown portal must expose data-dialog-portal='true'");
    assert.ok(content.includes("notifyOverlayOpened"), "Dropdown must register with overlayCoordinator");
    assert.ok(!content.includes("onMouseDown={(e) => e.stopPropagation()}"), "Dropdown portal must not trap mousedown with stopPropagation");
});
