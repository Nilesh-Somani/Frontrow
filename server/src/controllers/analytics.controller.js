import mongoose from "mongoose";
import AnalyticsSnapshot from "../models/AnalyticsSnapshot.js";
import { buildAnalyticsSnapshot } from "../services/analytics.service.js";
import { checkUserPermission } from "../middleware/permission.middleware.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { isStrictObjectId } from "../utils/objectId.js";

export const getAnalytics = async (req, res, next) => {
    try {
        const requestedTimeFrame = req.query.timeFrame || "7d";
        const timeFrame = ["7d", "30d", "90d", "1y"].includes(requestedTimeFrame)
            ? requestedTimeFrame
            : "7d";
        const { user } = req;
        const role = user.role;

        // Granular permission enforcement for all non-headAdmin roles
        if (role !== "headAdmin") {
            const hasPerm = await checkUserPermission(user, "analytics_view");
            if (!hasPerm) {
                return res.status(403).json(new ApiResponse(403, null, "Access denied: missing required permission 'analytics_view'"));
            }
        }

        const rawEventId = req.query.eventId;
        const eventId = rawEventId && rawEventId !== "all" && isStrictObjectId(rawEventId)
            ? new mongoose.Types.ObjectId(rawEventId)
            : null;

        const query = {
            owner: user._id,
            role,
            timeFrame,
            eventId
        };

        let snapshot = await AnalyticsSnapshot.findOne(query);

        const forceRefresh = req.query.refresh === "true";
        const shouldRebuild =
            forceRefresh ||
            !snapshot ||
            Date.now() - new Date(snapshot.lastCalculatedAt).getTime() > 2 * 60 * 1000;

        if (shouldRebuild) {
            const calculated = await buildAnalyticsSnapshot({ user, role, timeFrame, eventId });

            snapshot = await AnalyticsSnapshot.findOneAndUpdate(
                query,
                {
                    ...query,
                    metrics: calculated.metrics,
                    trends: calculated.trends,
                    topEvents: calculated.topEvents,
                    topCategories: calculated.topCategories,
                    recentActivity: calculated.recentActivity,
                    comparison: calculated.comparison,
                    lastCalculatedAt: new Date()
                },
                { upsert: true, new: true }
            );
        }

        return res.status(200).json(new ApiResponse(200, snapshot, "Analytics fetched successfully"));
    } catch (error) {
        next(error);
    }
};