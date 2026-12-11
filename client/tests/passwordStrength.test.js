import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluatePasswordStrength, MIN_PASSWORD_LENGTH, STRENGTH_LEVELS } from "../src/utils/passwordStrength.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Password Strength: Handles empty and falsy input safely", () => {
    const res = evaluatePasswordStrength("");
    assert.equal(res.score, 0);
    assert.equal(res.hasMinLength, false);
    assert.equal(res.policyPassed, false);
    assert.ok(res.suggestions.length > 0);

    const resNull = evaluatePasswordStrength(null);
    assert.equal(resNull.score, 0);
    assert.equal(resNull.hasMinLength, false);
});

test("Password Strength: Distinguishes policy compliance from strength estimation", () => {
    // 1. Password that passes policy (>=8 chars) but is Very Weak (common/predictable)
    const weakButValidLength = evaluatePasswordStrength("password123");
    assert.equal(weakButValidLength.hasMinLength, true, "11 chars satisfies length policy");
    assert.equal(weakButValidLength.policyPassed, true);
    assert.equal(weakButValidLength.score, 0, "Common password must be scored Very Weak (0)");
    assert.equal(weakButValidLength.level.label, "Very Weak");

    // 2. Password that fails policy (<8 chars)
    const tooShort = evaluatePasswordStrength("Ab1!x");
    assert.equal(tooShort.hasMinLength, false, "5 chars fails minimum 8 length policy");
    assert.equal(tooShort.policyPassed, false);
    assert.ok(tooShort.suggestions.some(s => s.includes("8 characters")));
});

test("Password Strength: Correctly detects common passwords and predictable patterns", () => {
    // Top common password
    const common = evaluatePasswordStrength("12345678");
    assert.equal(common.score, 0);
    assert.ok(common.warning.toLowerCase().includes("common") || common.warning.toLowerCase().includes("sequence"));

    // Repeated characters
    const repeated = evaluatePasswordStrength("aaaaaaaa");
    assert.equal(repeated.score, 0);
    assert.ok(repeated.warning.toLowerCase().includes("repeat"));

    // Keyboard / alphabet sequence
    const seq = evaluatePasswordStrength("abcdefgh");
    assert.equal(seq.score, 0);
    assert.ok(seq.warning.toLowerCase().includes("sequence"));

    // Long predictable password
    const longPredictable = evaluatePasswordStrength("passwordpasswordpassword");
    assert.ok(longPredictable.score <= 1, "Repeated words should remain weak despite length");
});

test("Password Strength: Evaluates strong passphrases and randomized passwords", () => {
    // Multi-word passphrase
    const passphrase = evaluatePasswordStrength("correct horse battery staple");
    assert.equal(passphrase.score, 4, "Long multi-word passphrase should achieve high strength");
    assert.equal(passphrase.level.label, "Very Strong");
    assert.equal(passphrase.policyPassed, true);

    // High-entropy randomized string
    const randomized = evaluatePasswordStrength("kP9#mX2$vL5@wQ7&");
    assert.equal(randomized.score, 4);
    assert.equal(randomized.level.label, "Very Strong");
    assert.equal(randomized.policyPassed, true);
});

test("Password Strength: Supports international Unicode input without truncation or alteration", () => {
    const unicodePass = "München!Passwört99#";
    const res = evaluatePasswordStrength(unicodePass);
    assert.equal(res.hasMinLength, true);
    assert.ok(res.score >= 3, "Complex Unicode password should be recognized as Strong or Very Strong");
    assert.equal(res.policyPassed, true);
});

test("Password Strength: Detects user-specific information without leaking details", () => {
    const userInputs = ["johndoe", "john.doe@example.com", "John", "Doe"];
    const withUserInfo = evaluatePasswordStrength("johndoe12345", userInputs);
    assert.ok(withUserInfo.score <= 1, "Password containing username should be penalized");
    // Ensure warning discourages personal info without exposing what was matched
    assert.ok(
        withUserInfo.warning.length > 0,
        "Should provide warning about personal info or common pattern"
    );
});

test("Password Strength: One shared implementation used in Signup and SecuritySection", () => {
    const authPath = path.resolve(__dirname, "../src/pages/Auth.jsx");
    const securityPath = path.resolve(__dirname, "../src/sections/UserSettings/SecuritySection.jsx");

    const authContent = fs.readFileSync(authPath, "utf-8");
    const securityContent = fs.readFileSync(securityPath, "utf-8");

    // Both import and use PasswordStrengthMeter
    assert.ok(authContent.includes("PasswordStrengthMeter"), "Auth.jsx must use PasswordStrengthMeter for Signup");
    assert.ok(securityContent.includes("PasswordStrengthMeter"), "SecuritySection.jsx must use PasswordStrengthMeter for Change Password");

    // SecuritySection only checks New Password (NOT Current Password)
    assert.ok(!securityContent.includes('password={passwords.current}'), "SecuritySection must NOT run strength meter on Current Password");
    assert.ok(securityContent.includes('password={passwords.next}'), "SecuritySection must run strength meter on New Password (passwords.next)");

    // UI component exists in ui/ and components/
    const meterComponentPath = path.resolve(__dirname, "../src/components/PasswordStrengthMeter.jsx");
    assert.ok(fs.existsSync(meterComponentPath), "PasswordStrengthMeter component must exist");

    const meterContent = fs.readFileSync(meterComponentPath, "utf-8");
    // Accessibility: progressbar role, aria values, polite live region
    assert.ok(meterContent.includes('role="progressbar"'), "Meter must use role='progressbar'");
    assert.ok(meterContent.includes('aria-valuenow'), "Meter must include aria-valuenow");
    assert.ok(meterContent.includes('aria-valuetext'), "Meter must include aria-valuetext");
    assert.ok(meterContent.includes('aria-live="polite"'), "Meter must announce updates with aria-live='polite'");
    assert.ok(meterContent.includes('level.label'), "Meter must display text strength level alongside visual color");
});
