export const ORGANIZER_COMPLETION_GRACE_DAYS = 10;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Mirrors server 10-day incomplete/unapproved organizer countdown lock state.
 */
export function getOrganizerLockStatus(user, now = Date.now()) {
    if (!user || user.role !== "organizer") {
        return {
            applicable: false,
            isCompleted: true,
            isApproved: true,
            isLocked: false,
            daysRemaining: ORGANIZER_COMPLETION_GRACE_DAYS,
            hoursRemaining: 0,
            deadlineAt: null,
        };
    }

    if (user.organizerLockState) {
        return user.organizerLockState;
    }

    const org = user.organizerProfile || {};
    const hasCoreBusiness = Boolean(
        org.businessInfo?.businessName?.trim() &&
        org.businessInfo?.phone?.trim() &&
        org.businessInfo?.address?.trim()
    );
    const isCompleted = Boolean(org.isCompleted || hasCoreBusiness);
    const isApproved = org.status === "approved";

    if (isCompleted && isApproved) {
        return {
            applicable: false,
            isCompleted: true,
            isApproved: true,
            isLocked: false,
            daysRemaining: ORGANIZER_COMPLETION_GRACE_DAYS,
            hoursRemaining: 0,
            deadlineAt: org.incompleteDeadlineAt || null,
        };
    }

    const anchorMs = org.incompleteDeadlineAt
        ? new Date(org.incompleteDeadlineAt).getTime()
        : (user.createdAt ? new Date(user.createdAt).getTime() : now) +
          ORGANIZER_COMPLETION_GRACE_DAYS * MS_PER_DAY;

    const deadlineMs = Number.isNaN(anchorMs)
        ? now + ORGANIZER_COMPLETION_GRACE_DAYS * MS_PER_DAY
        : anchorMs;

    const remainingMs = Math.max(0, deadlineMs - now);
    const isLocked = remainingMs <= 0;
    const daysRemaining = isLocked ? 0 : Math.ceil(remainingMs / MS_PER_DAY);
    const hoursRemaining = isLocked ? 0 : Math.ceil(remainingMs / (60 * 60 * 1000));

    return {
        applicable: true,
        isCompleted,
        isApproved,
        isLocked,
        daysRemaining,
        hoursRemaining,
        deadlineAt: new Date(deadlineMs).toISOString(),
    };
}
