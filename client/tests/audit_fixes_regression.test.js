import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.resolve(__dirname, "../src");

test("a) All 10 locale JSON files have exact key parity with en.json and include settings.theme", () => {
    const localesDir = path.join(clientSrc, "locales");
    const files = fs
        .readdirSync(localesDir)
        .filter((file) => file.endsWith(".json"))
        .sort();

    assert.equal(files.length, 10, `Expected 10 locale files, found ${files.length}: ${files.join(", ")}`);
    assert.ok(files.includes("en.json"), "en.json must exist in locales/");

    const enData = JSON.parse(fs.readFileSync(path.join(localesDir, "en.json"), "utf8"));
    const enKeys = Object.keys(enData).sort();
    assert.ok(enKeys.includes("settings.theme"), "en.json must include settings.theme");

    for (const file of files) {
        const localeData = JSON.parse(fs.readFileSync(path.join(localesDir, file), "utf8"));
        const localeKeys = Object.keys(localeData).sort();

        assert.ok(
            Object.prototype.hasOwnProperty.call(localeData, "settings.theme") &&
                typeof localeData["settings.theme"] === "string" &&
                localeData["settings.theme"].trim().length > 0,
            `${file} must include a non-empty settings.theme key`
        );

        const missingKeys = enKeys.filter((k) => !Object.prototype.hasOwnProperty.call(localeData, k));
        const extraKeys = localeKeys.filter((k) => !Object.prototype.hasOwnProperty.call(enData, k));

        assert.deepEqual(missingKeys, [], `${file} is missing keys from en.json`);
        assert.deepEqual(extraKeys, [], `${file} has extra keys not in en.json`);
    }
});

test('b) DetailsTab.jsx uses locationMode !== "physical" for online event fields (never !== "online")', () => {
    const detailsTab = fs.readFileSync(
        path.join(clientSrc, "components/events/DetailsTab.jsx"),
        "utf8"
    );

    const onlineBlockMatch = detailsTab.match(
        /\{locationMode\s*!==\s*"physical"\s*&&\s*\(\s*<>([\s\S]*?)<\/>\s*\)\}/
    );
    assert.ok(
        onlineBlockMatch,
        'DetailsTab.jsx must render online event fields under {locationMode !== "physical" && (<>...</>)}'
    );
    assert.ok(
        onlineBlockMatch[1].includes("Online Platform") &&
            onlineBlockMatch[1].includes("Join URL") &&
            onlineBlockMatch[1].includes("Access Notes"),
        "Online fields block under locationMode !== \"physical\" must render Online Platform, Join URL, and Access Notes"
    );

    const nonOnlineBlocks = [...detailsTab.matchAll(/\{locationMode\s*!==\s*"online"\s*&&\s*\(([\s\S]*?)\n\s*\)\}/g)];
    for (const blockMatch of nonOnlineBlocks) {
        const blockBody = blockMatch[1];
        assert.equal(
            /Online Platform|Join URL|onlinePlatform|onlineJoinUrl|onlineAccessNotes/.test(blockBody),
            false,
            'DetailsTab.jsx must never gate online event fields with locationMode !== "online"'
        );
    }
});

test("c) TicketVerifier.jsx passes string-value onChange to <Textarea> (no .target.value)", () => {
    const ticketVerifier = fs.readFileSync(
        path.join(clientSrc, "pages/TicketVerifier.jsx"),
        "utf8"
    );

    const textareaMatches = [...ticketVerifier.matchAll(/<Textarea[\s\S]*?\/>/g)];
    assert.ok(textareaMatches.length >= 1, "TicketVerifier.jsx must render <Textarea>");

    for (const match of textareaMatches) {
        const block = match[0];
        assert.ok(
            /onChange=\{/.test(block),
            "<Textarea> in TicketVerifier.jsx must define an onChange prop"
        );
        assert.equal(
            /\.target\.value/.test(block),
            false,
            "<Textarea> in TicketVerifier.jsx must accept direct string value in onChange, not e.target.value"
        );
    }
});

test("d) ProtectedRoutes.jsx exempts /profile/section/organizer from locked-organizer redirect", () => {
    const protectedRoutes = fs.readFileSync(
        path.join(clientSrc, "components/ProtectedRoutes.jsx"),
        "utf8"
    );

    assert.ok(
        protectedRoutes.includes('"/profile/section/organizer"'),
        "ProtectedRoutes.jsx must reference /profile/section/organizer"
    );
    assert.ok(
        /isOrganizerProfileExempt/.test(protectedRoutes) &&
            /location\.pathname\s*===\s*"\/profile\/section\/organizer"/.test(protectedRoutes),
        "ProtectedRoutes.jsx must explicitly exempt /profile/section/organizer"
    );
    assert.ok(
        /if\s*\(\s*orgLock\.isLocked\s*&&[\s\S]*?!isOrganizerProfileExempt\s*\)/.test(protectedRoutes),
        "Locked-organizer redirect checks in ProtectedRoutes.jsx must guard with !isOrganizerProfileExempt"
    );
});

test("e) axios.js normalizes VITE_API_URL trailing /api and Auth.jsx / SecuritySection.jsx do not produce /api/api", async () => {
    const axiosSource = fs.readFileSync(path.join(clientSrc, "api/axios.js"), "utf8");
    const authSource = fs.readFileSync(path.join(clientSrc, "pages/Auth.jsx"), "utf8");
    const securitySource = fs.readFileSync(
        path.join(clientSrc, "sections/UserSettings/SecuritySection.jsx"),
        "utf8"
    );

    // Verify axios.js strips trailing slashes and trailing /api before appending /api
    assert.match(
        axiosSource,
        /\.replace\(\/\\\/\+\$\/,\s*""\)\s*\.replace\(\/\\\/api\$\/i,\s*""\)/,
        "axios.js must normalize trailing /api from VITE_API_URL"
    );
    assert.match(
        axiosSource,
        /baseURL:\s*`\$\{API_BASE_URL\}\/api`/,
        "axios.js must compose baseURL from normalized API_BASE_URL + /api"
    );

    // Simulate normalization on sample VITE_API_URL inputs and check composed URLs
    const normalizeOrigin = (raw) =>
        raw
            .trim()
            .replace(/\/+$/, "")
            .replace(/\/api$/i, "")
            .replace(/\/+$/, "");

    for (const sample of [
        "https://api.example.com",
        "https://api.example.com/",
        "https://api.example.com/api",
        "https://api.example.com/api/",
        "http://localhost:5000/API/",
    ]) {
        const origin = normalizeOrigin(sample);
        assert.ok(!/\/api$/i.test(origin), `Origin should not end with /api: ${origin}`);
        assert.ok(!`${origin}/api`.includes("/api/api"), "baseURL must never contain /api/api");
        assert.ok(
            !`${origin}/api/auth/oauth/google`.includes("/api/api"),
            "OAuth URL must never contain /api/api"
        );
    }

    // Verify Auth.jsx and SecuritySection.jsx normalize API_BASE_URL before appending /api/auth/...
    assert.match(
        authSource,
        /normalizedApiOrigin\s*=\s*API_BASE_URL\.replace\(\/\\\/\+\$\/,\s*""\)\.replace\(\/\\\/api\$\/i,\s*""\)/,
        "Auth.jsx must normalize API_BASE_URL into normalizedApiOrigin"
    );
    assert.match(
        authSource,
        /\$\{normalizedApiOrigin\}\/api\/auth\/oauth\//,
        "Auth.jsx must construct OAuth URLs using normalizedApiOrigin"
    );
    assert.equal(
        /\/api\/api/.test(authSource),
        false,
        "Auth.jsx must not contain /api/api"
    );

    assert.match(
        securitySource,
        /normalizedApiOrigin\s*=\s*API_BASE_URL\.replace\(\/\\\/\+\$\/,\s*""\)\.replace\(\/\\\/api\$\/i,\s*""\)/,
        "SecuritySection.jsx must normalize API_BASE_URL into normalizedApiOrigin"
    );
    assert.match(
        securitySource,
        /\$\{normalizedApiOrigin\}\/api\/auth\/oauth\/google/,
        "SecuritySection.jsx must construct OAuth connect URL using normalizedApiOrigin"
    );
    assert.equal(
        /\/api\/api/.test(securitySource),
        false,
        "SecuritySection.jsx must not contain /api/api"
    );
});
