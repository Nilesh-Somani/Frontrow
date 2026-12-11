import ErrorLog from "../models/ErrorLog.js";
import AuditLog from "../models/AuditLog.js";
import {
    getOrCreatePlatformSettings,
    updatePlatformSettings,
} from "../models/PlatformSettings.js";
import { ApiError } from "../utils/ApiError.js";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const VALID_TARGETS = new Set(["error", "audit", "both"]);

let cleanupTimer = null;

function normalizeTarget(rawTarget = "both") {
    const normalized = String(rawTarget || "both").trim().toLowerCase();
    if (!VALID_TARGETS.has(normalized)) {
        throw new ApiError(400, "Invalid cleanup target. Must be 'error', 'audit', or 'both'.");
    }
    return normalized;
}

function resolveRetentionDays(overrideValue, fallbackValue, fieldLabel = "retentionDays") {
    if (overrideValue === undefined || overrideValue === null || overrideValue === "") {
        return Number(fallbackValue) || 30;
    }
    const parsed = Number(overrideValue);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
        throw new ApiError(400, `${fieldLabel} must be an integer between 1 and 365`);
    }
    return parsed;
}

export async function previewLogCleanup({
    target = "both",
    errorRetentionDays,
    auditRetentionDays,
} = {}) {
    const resolvedTarget = normalizeTarget(target);
    const settings = await getOrCreatePlatformSettings();

    const resolvedErrorDays = resolveRetentionDays(
        errorRetentionDays,
        settings.errorLogRetentionDays,
        "errorRetentionDays"
    );
    const resolvedAuditDays = resolveRetentionDays(
        auditRetentionDays,
        settings.auditLogRetentionDays,
        "auditRetentionDays"
    );

    const now = Date.now();
    const errorCutoffDate = new Date(now - resolvedErrorDays * ONE_DAY_MS);
    const auditCutoffDate = new Date(now - resolvedAuditDays * ONE_DAY_MS);

    let errorLogsToDelete = 0;
    let preservedErrorLogs = 0;
    let totalMarkedErrorLogs = 0;

    let auditLogsToDelete = 0;
    let preservedAuditLogs = 0;
    let totalMarkedAuditLogs = 0;

    const tasks = [];

    if (resolvedTarget === "error" || resolvedTarget === "both") {
        tasks.push(
            ErrorLog.countDocuments({
                isMarked: { $ne: true },
                createdAt: { $lt: errorCutoffDate },
            }).then((count) => {
                errorLogsToDelete = count;
            }),
            ErrorLog.countDocuments({
                isMarked: true,
                createdAt: { $lt: errorCutoffDate },
            }).then((count) => {
                preservedErrorLogs = count;
            }),
            ErrorLog.countDocuments({ isMarked: true }).then((count) => {
                totalMarkedErrorLogs = count;
            })
        );
    }

    if (resolvedTarget === "audit" || resolvedTarget === "both") {
        tasks.push(
            AuditLog.countDocuments({
                isMarked: { $ne: true },
                createdAt: { $lt: auditCutoffDate },
            }).then((count) => {
                auditLogsToDelete = count;
            }),
            AuditLog.countDocuments({
                isMarked: true,
                createdAt: { $lt: auditCutoffDate },
            }).then((count) => {
                preservedAuditLogs = count;
            }),
            AuditLog.countDocuments({ isMarked: true }).then((count) => {
                totalMarkedAuditLogs = count;
            })
        );
    }

    await Promise.all(tasks);

    return {
        target: resolvedTarget,
        errorRetentionDays: resolvedErrorDays,
        auditRetentionDays: resolvedAuditDays,
        errorCutoffDate,
        auditCutoffDate,
        autoCleanLogsEnabled: settings.autoCleanLogsEnabled,
        lastLogCleanupAt: settings.lastLogCleanupAt,
        lastLogCleanupSummary: settings.lastLogCleanupSummary,
        errorLogsToDelete,
        auditLogsToDelete,
        preservedErrorLogs,
        preservedAuditLogs,
        totalToDelete: errorLogsToDelete + auditLogsToDelete,
        totalPreserved: preservedErrorLogs + preservedAuditLogs,
        counts: {
            errorLogsToDelete,
            auditLogsToDelete,
            totalToDelete: errorLogsToDelete + auditLogsToDelete,
            preservedErrorLogs,
            preservedAuditLogs,
            totalPreserved: preservedErrorLogs + preservedAuditLogs,
            totalMarkedErrorLogs,
            totalMarkedAuditLogs,
        },
        requiresConfirmation: true,
    };
}

export async function executeLogCleanup({
    target = "both",
    errorRetentionDays,
    auditRetentionDays,
    initiatedBy = null,
    reason = "manual",
} = {}) {
    const resolvedTarget = normalizeTarget(target);
    const settings = await getOrCreatePlatformSettings();

    const resolvedErrorDays = resolveRetentionDays(
        errorRetentionDays,
        settings.errorLogRetentionDays,
        "errorRetentionDays"
    );
    const resolvedAuditDays = resolveRetentionDays(
        auditRetentionDays,
        settings.auditLogRetentionDays,
        "auditRetentionDays"
    );

    const now = Date.now();
    const errorCutoffDate = new Date(now - resolvedErrorDays * ONE_DAY_MS);
    const auditCutoffDate = new Date(now - resolvedAuditDays * ONE_DAY_MS);

    let errorLogsDeleted = 0;
    let auditLogsDeleted = 0;
    let preservedErrorLogs = 0;
    let preservedAuditLogs = 0;

    if (resolvedTarget === "error" || resolvedTarget === "both") {
        preservedErrorLogs = await ErrorLog.countDocuments({
            isMarked: true,
            createdAt: { $lt: errorCutoffDate },
        });
        const deleteErrResult = await ErrorLog.deleteMany({
            isMarked: { $ne: true },
            createdAt: { $lt: errorCutoffDate },
        });
        errorLogsDeleted = deleteErrResult.deletedCount || 0;
    }

    if (resolvedTarget === "audit" || resolvedTarget === "both") {
        preservedAuditLogs = await AuditLog.countDocuments({
            isMarked: true,
            createdAt: { $lt: auditCutoffDate },
        });
        const deleteAuditResult = await AuditLog.deleteMany({
            isMarked: { $ne: true },
            createdAt: { $lt: auditCutoffDate },
        });
        auditLogsDeleted = deleteAuditResult.deletedCount || 0;
    }

    const cleanedAt = new Date();
    const summary = {
        errorLogsDeleted,
        auditLogsDeleted,
        preservedErrorLogs,
        preservedAuditLogs,
    };

    const updatedSettings = await updatePlatformSettings(
        {
            lastLogCleanupAt: cleanedAt,
            lastLogCleanupSummary: summary,
        },
        initiatedBy
    );

    if (initiatedBy) {
        await AuditLog.create({
            userId: initiatedBy,
            action: "ADMIN_ACTION",
            resource: "System",
            description: `Log cleanup (${reason}, target=${resolvedTarget}): deleted ${errorLogsDeleted} error log(s) and ${auditLogsDeleted} audit log(s); preserved ${preservedErrorLogs} error log(s) and ${preservedAuditLogs} audit log(s).`,
            details: {
                target: String(resolvedTarget),
                reason: String(reason),
                errorLogsDeleted: String(errorLogsDeleted),
                auditLogsDeleted: String(auditLogsDeleted),
                preservedErrorLogs: String(preservedErrorLogs),
                preservedAuditLogs: String(preservedAuditLogs),
            },
            statusCode: 200,
            success: true,
        }).catch(() => {});
    }

    return {
        target: resolvedTarget,
        reason,
        errorRetentionDays: resolvedErrorDays,
        auditRetentionDays: resolvedAuditDays,
        errorLogsDeleted,
        auditLogsDeleted,
        totalDeleted: errorLogsDeleted + auditLogsDeleted,
        preservedErrorLogs,
        preservedAuditLogs,
        totalPreserved: preservedErrorLogs + preservedAuditLogs,
        cleanedAt,
        summary,
        settings: updatedSettings,
    };
}

export function startLogCleanupScheduler() {
    if (process.env.NODE_ENV === "test") {
        return null;
    }
    if (cleanupTimer) {
        return cleanupTimer;
    }

    cleanupTimer = setInterval(async () => {
        try {
            const settings = await getOrCreatePlatformSettings();
            if (!settings.autoCleanLogsEnabled) {
                return;
            }
            await executeLogCleanup({
                target: "both",
                errorRetentionDays: settings.errorLogRetentionDays,
                auditRetentionDays: settings.auditLogRetentionDays,
                initiatedBy: null,
                reason: "scheduled",
            });
        } catch (err) {
            console.error("[LogCleanupScheduler] Scheduled cleanup failed:", err?.message || err);
        }
    }, ONE_DAY_MS);

    cleanupTimer.unref?.();
    return cleanupTimer;
}

export function stopLogCleanupScheduler() {
    if (cleanupTimer) {
        clearInterval(cleanupTimer);
        cleanupTimer = null;
    }
}
