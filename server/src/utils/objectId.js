import mongoose from "mongoose";

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;
const COMPOSITE_SLUG_ID_REGEX = /^.+--([0-9a-fA-F]{24})$/;

/**
 * Returns true strictly for a 24-character hex ObjectId string or ObjectId instance.
 * Prevents 12-character slugs/usernames from matching mongoose.Types.ObjectId.isValid().
 */
export function isStrictObjectId(raw) {
    if (!raw) return false;
    if (raw instanceof mongoose.Types.ObjectId) return true;
    if (typeof raw !== "string") return false;
    return OBJECT_ID_HEX_REGEX.test(raw.trim());
}

/**
 * Resolves a valid 24-character MongoDB ObjectId from a raw parameter or composite `<slug>--<id>`.
 * Returns null if the value is a username, slug, or non-ObjectId string.
 */
export function resolveValidObjectId(raw) {
    if (!raw) return null;
    if (raw instanceof mongoose.Types.ObjectId) return raw;
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (OBJECT_ID_HEX_REGEX.test(trimmed)) {
        return trimmed;
    }
    const compositeMatch = trimmed.match(COMPOSITE_SLUG_ID_REGEX);
    if (compositeMatch) {
        return compositeMatch[1];
    }
    return null;
}
