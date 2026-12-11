import express from "express";
import {
    getAllEvents,
    approveEvent,
    rejectEvent,
    bulkModerateEvents,
    getAllUsers,
    createAdminAccount,
    updateUserRole,
    updateUserSettingsByAdmin,
    toggleUserSuspension,
    bulkUpdateUsers,
    getSuspensionAppeals,
    reviewSuspensionAppeal,
    getAllOrganizers,
    getOrganizerApplications,
    approveOrganizerApplication,
    rejectOrganizerApplication,
    getPermissions,
    updateRolePermissions,
    updateAccountPermissions,
    getAllAttendees,
    getAuditLogs,
    getAuditLogById,
    toggleAuditLogMark,
    getPlatformSettings,
    updatePlatformSettings,
    getLogsCleanupPreview,
    runLogsCleanup,
    getAdminDashboardOverview,
} from "../controllers/admin.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import {
    requirePermission,
    requireAnyPermission,
} from "../middleware/permission.middleware.js";
import { adminRateLimiter } from "../middleware/securityGateway.middleware.js";

const router = express.Router();

router.use(protect);
router.use(adminRateLimiter);

/* ---------- DASHBOARD OVERVIEW ---------- */
router.get(
    "/dashboard-overview",
    requireAnyPermission(["events_manage", "events_approve", "users_view", "users_manage", "analytics_view"]),
    getAdminDashboardOverview
);

/* ---------- EVENTS ---------- */
router.get("/events", requireAnyPermission(["events_manage", "events_approve"]), getAllEvents);
router.patch("/events/bulk", requirePermission("events_approve"), bulkModerateEvents);
router.patch("/events/:id/approve", requirePermission("events_approve"), approveEvent);
router.patch("/events/:id/reject", requirePermission("events_approve"), rejectEvent);

/* ---------- USERS ---------- */
router.get("/users", requireAnyPermission(["users_view", "users_manage"]), getAllUsers);
router.post("/users/create-admin", createAdminAccount); // Strictly Head Admin only (enforced in controller)
router.patch("/users/bulk-status", requirePermission("users_delete"), bulkUpdateUsers);
router.patch("/users/:id/role", requireAnyPermission(["users_manage", "users_edit"]), updateUserRole);
router.put("/users/:id/settings", requireAnyPermission(["settings_manage", "users_edit"]), updateUserSettingsByAdmin);
router.patch("/users/:id/status", requirePermission("users_delete"), toggleUserSuspension);
router.get("/suspension-appeals", requirePermission("users_view"), getSuspensionAppeals);
router.patch("/users/:id/appeal", requirePermission("users_delete"), reviewSuspensionAppeal);

/* ---------- ORGANIZERS & APPLICATIONS ---------- */
router.get("/organizers", requireAnyPermission(["organizers_manage", "organizers_approve"]), getAllOrganizers);
router.get("/organizers/applications", requireAnyPermission(["organizers_manage", "organizers_approve"]), getOrganizerApplications);
router.patch("/organizers/applications/:id/approve", requirePermission("organizers_approve"), approveOrganizerApplication);
router.patch("/organizers/applications/:id/reject", requirePermission("organizers_approve"), rejectOrganizerApplication);

/* ---------- PERMISSIONS ---------- */
router.get("/permissions", requirePermission("permissions_manage"), getPermissions);
router.patch("/permissions", requirePermission("permissions_manage"), updateRolePermissions);
router.patch("/permissions/role/user", requirePermission("permissions_manage"), updateRolePermissions);
router.patch("/permissions/account/:userId", requirePermission("permissions_manage"), updateAccountPermissions);

/* ---------- ATTENDEES ---------- */
router.get("/attendees", requirePermission("bookings_manage"), getAllAttendees);

/* ---------- AUDIT LOGS & LOG CLEANUP ---------- */
router.get("/audit-logs", requirePermission("audit_logs_view"), getAuditLogs);
router.get("/audit-logs/:id", requirePermission("audit_logs_details"), getAuditLogById);
router.patch(
    "/audit-logs/:id/mark",
    requireAnyPermission(["audit_logs_manage", "settings_manage", "permissions_manage"]),
    toggleAuditLogMark
);

/* ---------- WEBSITE / PLATFORM SETTINGS ---------- */
router.get(
    "/settings",
    requireAnyPermission(["settings_manage", "permissions_manage"]),
    getPlatformSettings
);
router.put(
    "/settings",
    requireAnyPermission(["settings_manage", "permissions_manage"]),
    updatePlatformSettings
);

/* ---------- LOG CLEANER (CONFIRMATION REQUIRED) ---------- */
router.get(
    "/logs/cleanup-preview",
    requireAnyPermission(["settings_manage", "permissions_manage", "error_logs_manage", "audit_logs_manage"]),
    getLogsCleanupPreview
);
router.post(
    "/logs/cleanup",
    requireAnyPermission(["settings_manage", "permissions_manage", "error_logs_manage", "audit_logs_manage"]),
    runLogsCleanup
);

export default router;
