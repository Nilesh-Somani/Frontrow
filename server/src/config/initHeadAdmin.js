import bcrypt from "bcryptjs";
import User from "../models/User.js";

/**
 * Idempotent initialization of the single Head Admin account from environment variables.
 * Safe to execute on every server boot. Enforces that only ONE headAdmin account exists.
 */
export const initHeadAdmin = async () => {
    try {
        const isProduction = process.env.NODE_ENV === "production";
        const headAdminEmail = (process.env.HEAD_ADMIN_EMAIL || "headadmin@frontrow.com").trim().toLowerCase();
        const configuredPassword = process.env.HEAD_ADMIN_PASSWORD ? String(process.env.HEAD_ADMIN_PASSWORD).trim() : "";
        const headAdminPassword = configuredPassword || (isProduction ? "" : "HeadAdmin@12345");
        const headAdminUserId = (process.env.HEAD_ADMIN_USER_ID || "headadmin").trim().toLowerCase();

        // Check if a headAdmin already exists anywhere in the system (singleton enforcement)
        const existingHeadAdmin = await User.findOne({ role: "headAdmin" });
        if (existingHeadAdmin) {
            if (existingHeadAdmin.security?.accountDeleted) {
                existingHeadAdmin.security.accountDeleted = false;
                await existingHeadAdmin.save();
                console.log(`[HeadAdmin] Reactivated existing Head Admin account: ${existingHeadAdmin.email}`);
            }
            return existingHeadAdmin;
        }

        if (isProduction && !configuredPassword) {
            console.warn(
                "[HeadAdmin] HEAD_ADMIN_PASSWORD is not set in production. Skipping default Head Admin seeding to avoid creating weak default credentials."
            );
            return null;
        }

        // Check if an account with the configured email or userId already exists
        let headAdmin = await User.findOne({
            $or: [{ email: headAdminEmail }, { userId: headAdminUserId }],
        });

        if (!headAdmin) {
            const hashedPassword = await bcrypt.hash(headAdminPassword, 10);
            headAdmin = await User.create({
                email: headAdminEmail,
                userId: headAdminUserId,
                password: hashedPassword,
                role: "headAdmin",
                profileStatus: "completed",
                profile: {
                    firstName: "Head",
                    lastName: "Admin",
                    bio: "Principal Platform Administrator",
                },
                security: {
                    twoFactorEnabled: false,
                    accountDeleted: false,
                },
            });
            console.log(`[HeadAdmin] Initialized primary Head Admin account: ${headAdminEmail}`);
        } else {
            headAdmin.role = "headAdmin";
            if (headAdmin.security) {
                headAdmin.security.accountDeleted = false;
            }
            await headAdmin.save();
            console.log(`[HeadAdmin] Reconciled Head Admin privileges for: ${headAdmin.email}`);
        }

        return headAdmin;
    } catch (error) {
        console.error("[HeadAdmin] Failed to initialize Head Admin:", error.message);
        return null;
    }
};

export default initHeadAdmin;
