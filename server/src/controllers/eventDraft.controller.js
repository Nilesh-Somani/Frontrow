import EventDraft from "../models/EventDraft.js";

const ALLOWED_DRAFT_FIELDS = [
    "title",
    "description",
    "categories",
    "tags",
    "eventType",
    "date",
    "startTime",
    "durationHours",
    "timezone",
    "currency",
    "originalCurrency",
    "currencyRateMode",
    "lockedExchangeRates",
    "payoutConfig",
    "startsAt",
    "endsAt",
    "location",
    "images",
    "tickets",
    "capacity",
    "allowWaitList",
    "highlights",
    "schedule",
    "policies",
    "lastStep",
];

/**
 * GET /event-draft
 * Fetch current user's draft
 */
export const getEventDraft = async (req, res, next) => {
    try {
        const draft = await EventDraft.findOne({
            organizer: req.user.id,
        });

        res.status(200).json(draft); // can be null
    } catch (err) {
        next(err);
    }
};

/**
 * POST /event-draft
 * Create or update draft (UPSERT)
 */
export const saveEventDraft = async (req, res, next) => {
    try {
        const safeDraftPatch = {};
        for (const field of ALLOWED_DRAFT_FIELDS) {
            if (req.body && req.body[field] !== undefined) {
                safeDraftPatch[field] = req.body[field];
            }
        }

        const draft = await EventDraft.findOneAndUpdate(
            { organizer: req.user.id },
            {
                ...safeDraftPatch,
                organizer: req.user.id,
            },
            {
                new: true,
                upsert: true,
                setDefaultsOnInsert: true,
                runValidators: true,
            }
        );

        res.status(200).json(draft);
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /event-draft
 * Remove draft after publish
 */
export const deleteEventDraft = async (req, res, next) => {
    try {
        await EventDraft.findOneAndDelete({
            organizer: req.user.id,
        });

        res.status(200).json({ message: "Draft cleared" });
    } catch (err) {
        next(err);
    }
};
