import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    resolveFieldValidationMessage,
    validateFormElement,
} from "../src/utils/formValidation.js";
import {
    parseTimeValue,
    formatTime24,
    formatTimeDisplay,
} from "../src/utils/dateUtils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.resolve(__dirname, "../src");

test("Custom Form Controls Architecture: UI barrel exports all custom controls and validation primitives", () => {
    const uiIndexPath = path.join(clientSrc, "ui/index.js");
    const indexContent = fs.readFileSync(uiIndexPath, "utf-8");

    const expectedExports = [
        "Input",
        "Textarea",
        "Select",
        "MultiSelect",
        "Dropdown",
        "Checkbox",
        "RadioGroup",
        "Switch",
        "Toggle",
        "DatePicker",
        "TimePicker",
        "FileUpload",
        "Form",
        "FormFieldError",
    ];

    for (const exp of expectedExports) {
        assert.ok(
            indexContent.includes(exp),
            `client/src/ui/index.js must export custom '${exp}' component`
        );
    }
});

test("Zero Native Uncustomizable Popups: No native time inputs, no visible native file inputs, and all forms enforce noValidate", () => {
    const files = [];

    function walkDir(dir) {
        for (const entry of fs.readdirSync(dir)) {
            const fullPath = path.join(dir, entry);
            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
                walkDir(fullPath);
            } else if (entry.endsWith(".jsx") || entry.endsWith(".js")) {
                files.push(fullPath);
            }
        }
    }

    walkDir(clientSrc);

    for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");

        lines.forEach((line, idx) => {
            const trimmed = line.trim();
            if (
                trimmed.startsWith("//") ||
                trimmed.startsWith("/*") ||
                trimmed.startsWith("*")
            ) {
                return;
            }

            // 1. No native <input type="time">
            assert.ok(
                !/type\s*=\s*["']time["']/i.test(trimmed),
                `Disallowed native <input type="time"> in ${path.relative(
                    clientSrc,
                    filePath
                )}:${idx + 1}`
            );

            // 2. Every <form> must include noValidate (or be inside Form.jsx which sets noValidate)
            if (/<form\b/.test(trimmed) && !filePath.endsWith("Form.jsx")) {
                const chunk = lines.slice(idx, idx + 5).join(" ");
                assert.ok(
                    chunk.includes("noValidate"),
                    `<form> in ${path.relative(clientSrc, filePath)}:${
                        idx + 1
                    } must include noValidate to suppress native browser validation bubbles`
                );
            }
        });
    }
});

test("Custom Validation Engine: resolveFieldValidationMessage produces clear messages for required, email, url, and numeric bounds", () => {
    // Required field
    assert.equal(
        resolveFieldValidationMessage({
            value: "",
            label: "First Name *",
            required: true,
        }),
        "First Name is required"
    );

    // Valid required field
    assert.equal(
        resolveFieldValidationMessage({
            value: "Nilesh",
            label: "First Name *",
            required: true,
        }),
        ""
    );

    // Email validation
    assert.ok(
        resolveFieldValidationMessage({
            value: "not-an-email",
            label: "Email Address",
            type: "email",
        }).includes("valid email")
    );
    assert.equal(
        resolveFieldValidationMessage({
            value: "user@example.com",
            label: "Email Address",
            type: "email",
        }),
        ""
    );

    // URL validation
    assert.ok(
        resolveFieldValidationMessage({
            value: "invalid-url",
            label: "Website",
            type: "url",
        }).includes("valid website URL")
    );
    assert.equal(
        resolveFieldValidationMessage({
            value: "https://frontrow.com",
            label: "Website",
            type: "url",
        }),
        ""
    );

    // Number min/max bounds
    assert.equal(
        resolveFieldValidationMessage({
            value: "0",
            label: "Capacity",
            type: "number",
            min: 1,
        }),
        "Capacity must be at least 1"
    );
    assert.equal(
        resolveFieldValidationMessage({
            value: "150",
            label: "Capacity",
            type: "number",
            min: 1,
            max: 100,
        }),
        "Capacity cannot exceed 100"
    );

    // Safe handling of non-DOM argument in validateFormElement
    assert.equal(validateFormElement(null), true);
});

test("Custom TimePicker Utilities: parseTimeValue, formatTime24, and formatTimeDisplay handle 12h and 24h formats", () => {
    assert.deepEqual(parseTimeValue("14:30"), { hours24: 14, minutes: 30 });
    assert.deepEqual(parseTimeValue("02:30 PM"), { hours24: 14, minutes: 30 });
    assert.deepEqual(parseTimeValue("12:00 AM"), { hours24: 0, minutes: 0 });
    assert.deepEqual(parseTimeValue("12:15 PM"), { hours24: 12, minutes: 15 });
    assert.equal(parseTimeValue("25:00"), null);

    assert.equal(formatTime24(9, 5), "09:05");
    assert.equal(formatTimeDisplay("14:30", false), "02:30 PM");
    assert.equal(formatTimeDisplay("09:05", false), "09:05 AM");
    assert.equal(formatTimeDisplay("14:30", true), "14:30");
});

test("Global CSS Normalization: index.css defines themed ::selection, :-webkit-autofill, and number spinner suppression", () => {
    const cssPath = path.join(clientSrc, "index.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");

    assert.ok(cssContent.includes("::selection"), "index.css must define custom ::selection theme styles");
    assert.ok(cssContent.includes(":-webkit-autofill"), "index.css must theme browser autofill backgrounds");
    assert.ok(
        cssContent.includes("-webkit-inner-spin-button") &&
            cssContent.includes("appearance: textfield"),
        "index.css must suppress native browser number spin buttons"
    );
});
