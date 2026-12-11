import mongoose from "mongoose";
import AuditLog from "../models/AuditLog.js";

/**
 * Resolves a valid 24-character MongoDB ObjectId from a raw parameter or composite slug--id.
 * Returns null if the value is a username, slug, or non-ObjectId string.
 */
export function resolveValidObjectId(raw) {
  if (!raw || typeof raw !== "string") {
    if (raw instanceof mongoose.Types.ObjectId) return raw;
    return null;
  }
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{24}$/.test(trimmed)) {
    return trimmed;
  }
  const compositeMatch = trimmed.match(/^.+--([0-9a-fA-F]{24})$/);
  if (compositeMatch) {
    return compositeMatch[1];
  }
  return null;
}

function extractSafeErrorMessage(data) {
  if (data === undefined || data === null) return undefined;
  let text = "";
  if (typeof data === "object") {
    text = data.message || data.error || JSON.stringify(data);
  } else {
    text = String(data);
    const trimmed = text.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object") {
          text = parsed.message || parsed.error || trimmed;
        }
      } catch {
        // keep trimmed string
      }
    } else if (/<[a-z][\s\S]*>/i.test(trimmed)) {
      text = trimmed.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    }
  }
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, 300) : undefined;
}

/**
 * Audit logging middleware
 * Logs all authenticated requests for compliance and security
 * Should be placed after auth middleware so req.user is available
 */
export const auditLogger = async (req, res, next) => {
  const originalSend = res.send;

  res.send = function (data) {
    // Log after response is sent
    if (req.user) {
      const action = getActionFromRequest(req);
      const resource = getResourceFromRequest(req);
      const cleanPath = String(req.originalUrl || req.path || "").split("?")[0];

      // Non-blocking audit log
      AuditLog.create({
        userId: req.user._id,
        action,
        resource,
        resourceId: getResourceIdFromRequest(req),
        description: `${req.method} ${cleanPath}`,
        status: res.statusCode < 400 ? "SUCCESS" : "FAILED",
        details: getDetailsFromRequest(req),
        ipAddress: req.ip || req.connection?.remoteAddress,
        userAgent: req.get("user-agent"),
        statusCode: res.statusCode,
        success: res.statusCode < 400,
        errorMessage: res.statusCode >= 400 ? extractSafeErrorMessage(data) : undefined,
      }).catch((err) => {
        console.error("Audit log failed:", err.message);
      });
    }

    res.send = originalSend;
    return res.send(data);
  };

  next();
};

/**
 * Determine action from request method and path
 */
function getActionFromRequest(req) {
  const path = String(req.originalUrl || req.path || "").split("?")[0];
  const method = String(req.method || "GET").toUpperCase();

  if (path.includes("/auth/login")) return "AUTH_LOGIN";
  if (path.includes("/auth/register")) return "AUTH_REGISTER";
  if (path.includes("/auth/logout")) return "AUTH_LOGOUT";

  if (path.includes("/admin/events") && path.includes("/approve")) return "EVENT_APPROVE";
  if (path.includes("/admin/events") && path.includes("/reject")) return "EVENT_REJECT";
  if (path.includes("/admin/users") && path.includes("/role")) return "ROLE_CHANGE";
  if (path.includes("/admin") && method !== "GET") return "ADMIN_ACTION";

  if (path.includes("/events") && method === "POST") return "EVENT_CREATE";
  if (path.includes("/events") && (method === "PUT" || method === "PATCH")) return "EVENT_UPDATE";
  if (path.includes("/events") && method === "DELETE") return "EVENT_DELETE";
  if (path.includes("/approve") && !path.includes("/organizers")) return "EVENT_APPROVE";
  if (path.includes("/reject") && !path.includes("/organizers")) return "EVENT_REJECT";

  if ((path.includes("/bookings") || path.includes("/booking")) && method === "POST") return "BOOKING_CREATE";
  if (path.includes("/payment/verify") || path.includes("/payments/verify")) return "PAYMENT_VERIFY";

  if ((path.includes("/users/profile") || path.includes("/user/profile")) && method === "PUT") {
    return "USER_PROFILE_UPDATE";
  }
  if (path.includes("/users/password") || path.includes("/user/password")) {
    return "USER_PASSWORD_CHANGE";
  }
  if (path.includes("/settings") && method !== "GET") return "USER_PROFILE_UPDATE";

  if ((path.includes("/category") || path.includes("/categories")) && method !== "GET") {
    return "ADMIN_ACTION";
  }

  if (path.startsWith("/api/")) return "GENERAL_REQUEST";
  return "UNKNOWN";
}

/**
 * Determine resource type from request path
 */
function getResourceFromRequest(req) {
  const path = String(req.originalUrl || req.path || "").split("?")[0];

  if (path.includes("/admin/events") || path.includes("/events") || path.includes("/event-draft")) return "Event";
  if (path.includes("/admin/users") || path.includes("/users") || path.includes("/user") || path.includes("/auth")) return "User";
  if (path.includes("/admin")) return "Admin";
  if (path.includes("/booking")) return "Booking";
  if (path.includes("/payment")) return "Payment";
  if (path.includes("/category") || path.includes("/categories")) return "Category";
  if (path.includes("/venue")) return "Venue";
  if (path.includes("/notification")) return "Notification";
  if (path.includes("/settings")) return "Settings";
  if (
    path.includes("/analytics") ||
    path.includes("/errors") ||
    path.includes("/scanners") ||
    path.includes("/currency") ||
    path.includes("/translations") ||
    path.includes("/upload") ||
    path.includes("/health")
  ) {
    return "System";
  }

  return "Unknown";
}

/**
 * Extract valid ObjectId resource ID from request (null when parameter is a slug/username)
 */
function getResourceIdFromRequest(req) {
  const candidates = [
    req.params?.id,
    req.params?.eventId,
    req.params?.userId,
    req.body?.eventId,
    req.body?.targetUserId,
    req.body?.userId,
  ];
  for (const candidate of candidates) {
    const validId = resolveValidObjectId(candidate);
    if (validId) return validId;
  }
  return null;
}

/**
 * Extract relevant details from request
 */
function getDetailsFromRequest(req) {
  const details = {
    method: req.method,
    path: req.path,
  };

  if (req.body?.eventId) details.eventId = String(req.body.eventId);
  if (req.body?.userId) details.targetUserId = String(req.body.userId);
  const rawParam = req.params?.id || req.params?.identifier || req.params?.eventId;
  if (rawParam) {
    details.resourceId = String(rawParam);
  }

  return details;
}
