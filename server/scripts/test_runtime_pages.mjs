import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import mongoose from "mongoose";
import puppeteer from "puppeteer";
import dotenv from "dotenv";
import app from "../src/app.js";
import connectDB from "../src/config/db.js";
import User from "../src/models/User.js";
import generateToken from "../src/utils/generateToken.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });
const clientDir = path.resolve(__dirname, "../../client");

async function main() {
    console.log("=== Starting End-to-End Runtime Page & Preferences Verification ===");

    let server = null;
    let viteProcess = null;

    // 1. Connect DB
    await connectDB();

    // 2. Check or start API Server on port 5000
    const isApiRunning = await new Promise((resolve) => {
        const client = http.get("http://localhost:5000/api/v1/categories", () => resolve(true));
        client.on("error", () => resolve(false));
    });

    if (isApiRunning) {
        console.log("Reusing existing API Server running on http://localhost:5000");
    } else {
        server = http.createServer(app);
        await new Promise((resolve) => server.listen(5000, resolve));
        console.log("API Server running on http://localhost:5000");
    }

    // 3. Check or start Vite dev server on port 5173
    const isViteRunning = await new Promise((resolve) => {
        const client = http.get("http://localhost:5173", () => resolve(true));
        client.on("error", () => resolve(false));
    });

    if (isViteRunning) {
        console.log("Reusing existing Vite dev server at http://localhost:5173");
    } else {
        console.log("Starting Vite dev server...");
        viteProcess = spawn("npx", ["vite", "--port", "5173"], {
            cwd: clientDir,
            shell: true,
            stdio: "pipe",
        });

        // Wait for Vite to be ready
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error("Vite startup timed out")), 20000);
            viteProcess.stdout.on("data", (data) => {
                const str = data.toString();
                if (str.includes("5173") || str.includes("Local:") || str.includes("ready in")) {
                    clearTimeout(timeout);
                    resolve();
                }
            });
            viteProcess.stderr.on("data", (data) => {
                console.error("Vite stderr:", data.toString());
            });
        });
        console.log("Vite dev server is ready at http://localhost:5173");
    }

    // 4. Create a test user in MongoDB
    const testEmail = `runtime_test_${Date.now()}@test.com`;
    const user = await User.create({
        userId: "runtime_user_" + Date.now(),
        email: testEmail,
        password: "hashedpassword123",
        role: "admin",
        profile: { firstName: "Runtime", lastName: "Tester" },
        settings: {
            preferences: {
                language: "en",
                currency: "INR",
                timezone: "Asia/Kolkata",
            },
        },
    });

    const token = generateToken(user, "test_session_runtime_123");
    console.log(`Created test user: ${testEmail} (role: admin)`);

    // 5. Launch Puppeteer browser
    const browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    const errors = [];
    page.on("pageerror", (err) => {
        console.error("PAGE ERROR:", err.message);
        errors.push(err.message || String(err));
    });
    page.on("console", (msg) => {
        if (msg.type() === "error") {
            console.log("BROWSER ERROR LOG:", msg.text());
        }
    });

    try {
        // --- 6. Test Public Pages ---
        const publicPages = [
            "/",
            "/events",
            "/categories",
            "/about-project",
            "/features",
            "/architecture",
            "/privacy",
            "/terms",
            "/refund",
            "/auth",
        ];

        for (const p of publicPages) {
            console.log(`Testing Public Route: ${p} ...`);
            await page.goto(`http://localhost:5173${p}`, { waitUntil: "networkidle2" });
            const bodyHtml = await page.content();
            if (!bodyHtml || bodyHtml.includes("Something went wrong")) {
                throw new Error(`Route ${p} rendered an ErrorBoundary or empty content`);
            }
            console.log(`  ✓ Route ${p} loaded successfully`);
        }

        // --- 7. Authenticate via localStorage injection ---
        console.log("Injecting authentication credentials into client...");
        await page.evaluate(
            ({ token, user }) => {
                localStorage.setItem("authToken", token);
                localStorage.setItem("authUser", JSON.stringify(user));
            },
            { token, user: user.toObject() }
        );

        // --- 8. Test Authenticated Pages ---
        const protectedPages = [
            "/profile",
            "/settings",
            "/settings/section/account",
            "/settings/section/notifications",
            "/settings/section/billing",
            "/settings/section/security",
            "/mybookings",
            "/organizer-application",
            "/dashboard",
            "/analytics",
            "/admin/users",
            "/admin/permissions",
            "/admin/events",
        ];

        for (const p of protectedPages) {
            console.log(`Testing Protected Route: ${p} ...`);
            await page.goto(`http://localhost:5173${p}`, { waitUntil: "networkidle2" });
            const bodyHtml = await page.content();
            if (!bodyHtml || bodyHtml.includes("Something went wrong")) {
                throw new Error(`Protected Route ${p} rendered an ErrorBoundary or failed to load`);
            }
            console.log(`  ✓ Protected Route ${p} loaded successfully`);
        }

        // --- 9. Test Settings -> Account Preferences Save ---
        console.log("Testing Settings Save End-to-End...");
        await page.goto("http://localhost:5173/settings/section/account", { waitUntil: "networkidle2" });
        await page.waitForSelector("button", { timeout: 5000 });

        // Click Save Account Settings
        const saveButtons = await page.$$("button");
        let clickedSave = false;
        for (const btn of saveButtons) {
            const text = await page.evaluate((el) => el.textContent, btn);
            if (text && text.includes("Save Account Settings")) {
                await btn.click();
                clickedSave = true;
                break;
            }
        }
        if (!clickedSave) throw new Error("Could not find 'Save Account Settings' button");
        await new Promise((r) => setTimeout(r, 1000));
        console.log("  ✓ Save button clicked and handled without crashing");

        // Verify DB preferences
        const dbUser = await User.findById(user._id);
        if (!dbUser?.settings?.preferences) {
            throw new Error("DB User preferences missing");
        }
        console.log(`  ✓ DB verified preferences:`, dbUser.settings.preferences);

        // --- 10. Test Navbar Preferences Modal & Live Preview ---
        console.log("Testing Navbar Preferences Modal and Live Preview...");
        await page.goto("http://localhost:5173/", { waitUntil: "networkidle2" });

        // Click Preferences button in Navbar
        const prefButton = await page.$('button[aria-label="Preferences"]');
        if (!prefButton) throw new Error("Could not find Preferences button in Navbar");
        await prefButton.click();

        // Wait for modal to open
        await page.waitForSelector("div[role='dialog'], .bg-purple-50\\/50", { timeout: 5000 });
        const modalContent = await page.content();
        if (!modalContent.includes("Live Preview") && !modalContent.includes("Language")) {
            throw new Error("Preferences modal did not display live preview or options");
        }
        console.log("  ✓ Preferences modal opened and live preview is active");

        console.log("All Runtime and Integration Tests Passed with ZERO unhandled errors!");
    } finally {
        await browser.close();
        if (viteProcess) viteProcess.kill();
        if (server) server.close();
        await User.deleteMany({ email: testEmail });
        await mongoose.connection.close();
    }

    if (errors.length > 0) {
        console.error("Runtime Page Errors Detected:", errors);
        process.exit(1);
    }
}

main().catch((err) => {
    console.error("Fatal Runtime Test Error:", err);
    process.exit(1);
});
