import mongoose from "mongoose";

/**
 * Robust, non-destructive MongoDB connection handler.
 *
 * Safety invariants:
 * 1. Normal startup, dev restart, and hot reload NEVER drop databases, collections, or records.
 * 2. Automated test executions are strictly isolated to test databases (e.g. eventdb_test).
 * 3. Tests are actively prevented from connecting to persistent development or production databases.
 */
const connectDB = async ({ exitOnError = true } = {}) => {
    try {
        const isTestEnv =
            process.env.NODE_ENV === "test" ||
            process.argv.includes("--test") ||
            process.argv.some((arg) => typeof arg === "string" && (arg.includes("tests/") || arg.includes("tests\\")));

        let uri = process.env.MONGO_URI;

        if (isTestEnv) {
            // Isolate test database from development / production databases
            uri = process.env.MONGO_URI_TEST || "mongodb://127.0.0.1:27017/eventdb_test";

            // Guard: Automated tests must NEVER target persistent application databases
            const normalized = uri.toLowerCase();
            if (!normalized.includes("test") && !normalized.includes("mock") && !normalized.includes("memory")) {
                console.error(
                    `[FATAL DATA SAFETY VIOLATION] Automated tests attempted to connect to non-test database: ${uri}. Execution halted to protect persistent application data.`
                );
                process.exit(1);
            }
        } else {
            uri = uri || "mongodb://127.0.0.1:27017/eventdb";
        }

        await mongoose.connect(uri);
        const dbName = mongoose.connection.name;
        console.log(`[Database] Connected successfully to '${dbName}' (${isTestEnv ? "TEST ISOLATED" : "PERSISTENT"}).`);
    } catch (error) {
        console.error("[Database] Connection failed:", error.message);
        if (exitOnError) {
            process.exit(1);
        }
        throw error;
    }
};

export default connectDB;