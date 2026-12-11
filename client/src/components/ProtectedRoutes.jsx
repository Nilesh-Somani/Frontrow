import { Navigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import { getOrganizerLockStatus } from "../utils/organizerLock";

export default function ProtectedRoute({
    children,
    allowedRoles = null,
    requiredPermission = null,
    permission = null,
}) {
    const user = useSelector((state) => state.auth?.user);
    const location = useLocation();

    // Not logged in → remember where user wanted to go
    if (!user) {
        return (
            <Navigate
                to="/auth"
                replace
                state={{ from: location }}
            />
        );
    }

    const isHeadAdmin = user.role === "headAdmin";
    const orgLock = getOrganizerLockStatus(user);
    const isOrganizerProfileExempt =
        location.pathname === "/profile/section/organizer" ||
        location.pathname.startsWith("/profile/section/organizer/") ||
        location.pathname === "/profile/section";

    // Locked organizer (>10 days incomplete/unapproved) is restricted to guest access + completing organizer profile
    if (orgLock.isLocked && allowedRoles?.includes("organizer") && !isOrganizerProfileExempt) {
        return <Navigate to="/profile/section/organizer" replace />;
    }

    // Optional role check (headAdmin always satisfies admin routes)
    if (allowedRoles) {
        const hasRoleAccess =
            isHeadAdmin ||
            allowedRoles.includes(user.role) ||
            (isHeadAdmin && allowedRoles.includes("admin"));

        if (!hasRoleAccess) {
            return <Navigate to="/" replace />;
        }
    }

    // Granular permission check
    const activePermission = requiredPermission || permission;
    if (activePermission) {
        if (orgLock.isLocked && !isOrganizerProfileExempt) {
            return <Navigate to="/profile/section/organizer" replace />;
        }
        if (!hasPermission(user, activePermission)) {
            return <Navigate to="/dashboard" replace />;
        }
    }

    return children;
}
