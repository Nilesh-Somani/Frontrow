import RolePermission from "../models/RolePermission.js";
import { computeOrganizerLockState } from "../utils/organizerLock.js";
import {
    ALL_PERMISSION_KEYS,
    DEFAULT_ROLE_PERMISSIONS,
    buildBaseFalsePermissions,
    getDefaultPermissionsForRole,
    getFullPermissions,
} from "../config/permissions.js";

/**
 * Resolves all effective permissions for a user into a plain key-value object.
 * - headAdmin: implicit full permissions (all keys true, unchangeable)
 * - scanner: virtual gate-staff credential strictly restricted to ticket_verify
 * - user: one shared RolePermission config for all user accounts (merged with user defaults)
 * - organizer / admin: separate per-account permissions on user.permissions (merged with role defaults)
 */
export const getEffectiveUserPermissions = async (user) => {
    if (!user) return {};

    if (user.isScannerAccount || user.role === "scanner") {
        return {
            ...buildBaseFalsePermissions(),
            ticket_verify: true,
        };
    }

    if (user.role === "headAdmin") {
        return getFullPermissions();
    }

    if (user.role === "user") {
        const defaults = getDefaultPermissionsForRole("user");
        const roleDoc = await RolePermission.findOne({ role: "user" });
        const rolePerms = roleDoc?.permissions
            ? (roleDoc.permissions.toObject ? roleDoc.permissions.toObject() : { ...roleDoc.permissions })
            : {};

        const effective = {};
        for (const key of ALL_PERMISSION_KEYS) {
            if (rolePerms && Object.prototype.hasOwnProperty.call(rolePerms, key) && rolePerms[key] !== undefined) {
                effective[key] = Boolean(rolePerms[key]);
            } else {
                effective[key] = Boolean(defaults[key]);
            }
        }
        return effective;
    }

    // Per-account permissions for organizer and admin
    if (user.role === "organizer") {
        const lockState = computeOrganizerLockState(user);
        if (lockState.isLocked) {
            return {
                ...buildBaseFalsePermissions(),
                events_view: true,
                organizers_apply: true,
            };
        }
    }

    const defaults = getDefaultPermissionsForRole(user.role);
    const userPerms =
        user.permissions && typeof user.permissions === "object"
            ? (user.permissions.toObject ? user.permissions.toObject() : user.permissions)
            : {};

    const effective = {};
    for (const key of ALL_PERMISSION_KEYS) {
        if (Object.prototype.hasOwnProperty.call(userPerms, key) && userPerms[key] !== undefined) {
            effective[key] = Boolean(userPerms[key]);
        } else {
            effective[key] = Boolean(defaults[key]);
        }
    }
    return effective;
};

/**
 * Check if a user has a specific granular permission.
 */
export const checkUserPermission = async (user, permissionKey) => {
    if (!user || !permissionKey) return false;
    if (user.isScannerAccount || user.role === "scanner") {
        return permissionKey === "ticket_verify";
    }
    if (user.role === "headAdmin") return true;

    if (user.role === "user") {
        const roleDoc = await RolePermission.findOne({ role: "user" });
        if (
            roleDoc?.permissions &&
            Object.prototype.hasOwnProperty.call(roleDoc.permissions, permissionKey) &&
            roleDoc.permissions[permissionKey] !== undefined
        ) {
            return Boolean(roleDoc.permissions[permissionKey]);
        }
        return Boolean(DEFAULT_ROLE_PERMISSIONS.user?.[permissionKey]);
    }

    // organizer and admin use separate per-account permissions
    if (user.role === "organizer") {
        const lockState = computeOrganizerLockState(user);
        if (lockState.isLocked) {
            return permissionKey === "events_view" || permissionKey === "organizers_apply";
        }
    }

    const userPerms =
        user.permissions && typeof user.permissions === "object"
            ? (user.permissions.toObject ? user.permissions.toObject() : user.permissions)
            : {};

    if (Object.prototype.hasOwnProperty.call(userPerms, permissionKey) && userPerms[permissionKey] !== undefined) {
        return Boolean(userPerms[permissionKey]);
    }

    return Boolean(DEFAULT_ROLE_PERMISSIONS[user.role]?.[permissionKey]);
};

/**
 * Check if a user has at least one of the given granular permissions.
 */
export const checkAnyUserPermission = async (user, permissionKeys = []) => {
    if (!user) return false;
    if (user.role === "headAdmin") return true;
    const keys = Array.isArray(permissionKeys) ? permissionKeys : [permissionKeys];
    if (keys.length === 0) return true;

    const effective = await getEffectiveUserPermissions(user);
    return keys.some((key) => Boolean(effective[key]));
};

/**
 * Express middleware requiring a specific granular permission.
 * Rejects with 403 Forbidden if the user lacks the permission.
 */
export const requirePermission = (permissionKey) => async (req, res, next) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const allowed = await checkUserPermission(req.user, permissionKey);
        if (!allowed) {
            return res.status(403).json({
                success: false,
                message: `Access denied: missing required permission '${permissionKey}'`,
            });
        }

        next();
    } catch (error) {
        next(error);
    }
};

/**
 * Express middleware requiring ANY one of the specified granular permissions.
 */
export const requireAnyPermission = (permissionKeys = []) => async (req, res, next) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const keys = Array.isArray(permissionKeys) ? permissionKeys : [permissionKeys];
        const allowed = await checkAnyUserPermission(req.user, keys);
        if (!allowed) {
            return res.status(403).json({
                success: false,
                message: `Access denied: missing required permission (${keys.join(" or ")})`,
            });
        }

        next();
    } catch (error) {
        next(error);
    }
};
