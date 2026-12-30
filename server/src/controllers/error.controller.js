import mongoose from "mongoose";
import ErrorLog, { ERROR_LOG_STATUSES } from "../models/ErrorLog.js";
import AuditLog from "../models/AuditLog.js";
import { getOrCreatePlatformSettings } from "../models/PlatformSettings.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { isStrictObjectId } from "../utils/objectId.js";
import { sanitizeLogData } from "../utils/logError.js";

/**
 * Normalizes and sanitizes a serialized ErrorLog object, guaranteeing consistent
 * 3-state `status` (`pending` | `in_progress` | `resolved`) on legacy and new documents.
 */
function formatErrorLogRecord(err) {
    const obj = err?.toObject ? err.toObject() : { ...err };
    if (!obj.status || !ERROR_LOG_STATUSES.includes(obj.status)) {
        obj.status = obj.isResolved ? "resolved" : "pending";
    }
    obj.isResolved = obj.status === "resolved";
    if (obj.request) {
        obj.request.body = sanitizeLogData(obj.request.body);
        obj.request.params = sanitizeLogData(obj.request.params);
        obj.request.query = sanitizeLogData(obj.request.query);
    }
    return obj;
}

/**
 * Builds the MongoDB filter query for a given error status / legacy resolved value.
 */
function buildStatusFilter(rawStatus) {
    if (!rawStatus || rawStatus === "all") return null;
    const normalized = String(rawStatus).trim().toLowerCase().replace("-", "_");

    if (normalized === "pending" || normalized === "open") {
        return {
            $or: [
                { status: "pending" },
                { status: { $exists: false }, isResolved: { $ne: true } },
            ],
        };
    }
    if (normalized === "in_progress") {
        return { status: "in_progress" };
    }
    if (normalized === "resolved" || normalized === "true") {
        return {
            $or: [
                { status: "resolved" },
                { status: { $exists: false }, isResolved: true },
            ],
        };
    }
    if (normalized === "unresolved" || normalized === "false") {
        return { isResolved: false };
    }
    return null;
}

export const getErrors = async (req, res, next) => {
    try {
        let {
            page = 1,
            limit = 20,
            resolved,
            status,
            severity,
            marked,
            search = "",
            dateFrom = "",
            dateTo = "",
            sortBy = "newest",
        } = req.query;

        page = Math.max(1, Number(page) || 1);
        limit = Math.min(50, Math.max(1, Number(limit) || 20));

        const conditions = [];

        const statusFilter = buildStatusFilter(resolved !== undefined ? resolved : status);
        if (statusFilter) {
            conditions.push(statusFilter);
        }

        if (severity && severity !== "all") {
            conditions.push({ severity: severity.toLowerCase() });
        }

        if (marked === "true" || marked === true) {
            conditions.push({ isMarked: true });
        } else if (marked === "false" || marked === false) {
            conditions.push({ isMarked: { $ne: true } });
        }

        if (dateFrom || dateTo) {
            const createdAt = {};
            if (dateFrom) createdAt.$gte = new Date(dateFrom);
            if (dateTo) {
                const toDate = new Date(dateTo);
                toDate.setHours(23, 59, 59, 999);
                createdAt.$lte = toDate;
            }
            conditions.push({ createdAt });
        }

        if (search && search.trim()) {
            const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const searchRegex = new RegExp(escapedSearch, "i");
            conditions.push({
                $or: [
                    { message: searchRegex },
                    { route: searchRegex },
                    { controller: searchRegex },
                    { service: searchRegex },
                    { "user.email": searchRegex },
                ],
            });
        }

        const filter = conditions.length > 0 ? { $and: conditions } : {};
        const sort = sortBy === "oldest" ? { createdAt: 1 } : { createdAt: -1 };

        const [errors, total, pendingCount, inProgressCount, resolvedCount, markedCount, settings] = await Promise.all([
            ErrorLog.find(filter)
                .sort(sort)
                .skip((page - 1) * limit)
                .limit(limit)
                .populate("resolvedBy", "userId email role profile.firstName profile.lastName")
                .populate("markedBy", "userId email role profile.firstName profile.lastName"),
            ErrorLog.countDocuments(filter),
            ErrorLog.countDocuments(buildStatusFilter("pending")),
            ErrorLog.countDocuments(buildStatusFilter("in_progress")),
            ErrorLog.countDocuments(buildStatusFilter("resolved")),
            ErrorLog.countDocuments({ isMarked: true }),
            getOrCreatePlatformSettings(),
        ]);

        const totalPages = Math.ceil(total / limit) || 1;
        const sanitizedErrors = errors.map(formatErrorLogRecord);
        const retentionDays = settings.errorLogRetentionDays;

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    errors: sanitizedErrors,
                    total,
                    page,
                    limit,
                    totalPages,
                    markedCount,
                    retentionDays,
                    meta: {
                        markedCount,
                        retentionDays,
                        autoCleanLogsEnabled: settings.autoCleanLogsEnabled,
                        maxLimit: 50,
                    },
                    statusCounts: {
                        pending: pendingCount,
                        in_progress: inProgressCount,
                        resolved: resolvedCount,
                        total: pendingCount + inProgressCount + resolvedCount,
                    },
                },
                "Errors fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const getErrorById = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid error log ID");
        }

        const errorLog = await ErrorLog.findById(req.params.id)
            .populate("resolvedBy", "userId email role profile.firstName profile.lastName")
            .populate("markedBy", "userId email role profile.firstName profile.lastName");

        if (!errorLog) {
            throw new ApiError(404, "Error log not found");
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                { error: formatErrorLogRecord(errorLog) },
                "Error log details fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Transitions an error log between `pending`, `in_progress`, and `resolved`,
 * keeping `isResolved`, `resolvedBy`, and `resolvedAt` synchronized.
 */
export const updateErrorStatus = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid error log ID");
        }

        const nextStatus = String(req.body?.status || "").trim().toLowerCase().replace("-", "_");

        if (!ERROR_LOG_STATUSES.includes(nextStatus)) {
            throw new ApiError(
                400,
                `Invalid status "${req.body?.status || ""}". Must be one of: ${ERROR_LOG_STATUSES.join(", ")}`
            );
        }

        const isResolved = nextStatus === "resolved";
        const updatePayload = {
            status: nextStatus,
            isResolved,
            resolvedBy: isResolved ? req.user._id : null,
            resolvedAt: isResolved ? new Date() : null,
        };

        const error = await ErrorLog.findByIdAndUpdate(
            req.params.id,
            updatePayload,
            { new: true, runValidators: true }
        )
            .populate("resolvedBy", "userId email role profile.firstName profile.lastName")
            .populate("markedBy", "userId email role profile.firstName profile.lastName");

        if (!error) {
            throw new ApiError(404, "Error log not found");
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                { error: formatErrorLogRecord(error) },
                `Error status updated to ${nextStatus}`
            )
        );
    } catch (error) {
        next(error);
    }
};

export const resolveError = async (req, res, next) => {
    req.body = { ...(req.body || {}), status: req.body?.status || "resolved" };
    return updateErrorStatus(req, res, next);
};

export const toggleErrorMark = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid error log ID");
        }

        const errorLog = await ErrorLog.findById(req.params.id);
        if (!errorLog) {
            throw new ApiError(404, "Error log not found");
        }

        let nextMarked;
        if (req.body && typeof req.body.isMarked === "boolean") {
            nextMarked = req.body.isMarked;
        } else if (req.body && req.body.marked !== undefined) {
            nextMarked = req.body.marked === true || req.body.marked === "true";
        } else {
            nextMarked = !Boolean(errorLog.isMarked);
        }

        errorLog.isMarked = nextMarked;
        errorLog.markedBy = nextMarked ? req.user._id : null;
        errorLog.markedAt = nextMarked ? new Date() : null;
        await errorLog.save();

        await errorLog.populate([
            { path: "resolvedBy", select: "userId email role profile.firstName profile.lastName" },
            { path: "markedBy", select: "userId email role profile.firstName profile.lastName" },
        ]);

        await AuditLog.create({
            userId: req.user._id,
            action: "ADMIN_ACTION",
            resource: "System",
            resourceId: errorLog._id,
            description: `${nextMarked ? "Marked" : "Unmarked"} error log ${errorLog._id} for preservation`,
            details: {
                actor: req.user?.email || String(req.user._id),
                targetType: "ErrorLog",
                isMarked: String(nextMarked),
            },
            ipAddress: req.ip || req.connection?.remoteAddress,
            userAgent: typeof req.get === "function" ? req.get("user-agent") : "unknown",
            statusCode: 200,
            success: true,
        }).catch(() => {});

        return res.status(200).json(
            new ApiResponse(
                200,
                { error: formatErrorLogRecord(errorLog) },
                nextMarked ? "Error log marked for preservation" : "Error log mark removed"
            )
        );
    } catch (error) {
        next(error);
    }
};
