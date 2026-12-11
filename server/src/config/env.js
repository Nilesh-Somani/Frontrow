import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env first, then fallback to current working directory .env
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

const jwtSecret = String(process.env.JWT_SECRET || "").trim();
if (process.env.NODE_ENV === "production") {
    if (!jwtSecret || jwtSecret.length < 16) {
        const msg =
            "[Env] FATAL: JWT_SECRET must be configured and at least 16 characters long in production.";
        console.error(msg);
        throw new Error(msg);
    }
} else if (!jwtSecret && process.env.NODE_ENV !== "test") {
    console.warn("[Env] Warning: JWT_SECRET is not set. Set JWT_SECRET before deploying to production.");
}