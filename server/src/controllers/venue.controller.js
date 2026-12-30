import mongoose from "mongoose";
import Event from "../models/Event.js";
import Venue from "../models/Venue.js";
import { geocodeLocation } from "../services/geocoding.service.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { isStrictObjectId } from "../utils/objectId.js";

const ALLOWED_VENUE_FIELDS = [
    "name",
    "address",
    "city",
    "state",
    "country",
    "parking",
    "entryNotes",
    "venueType",
    "capacity",
    "costPerDay",
    "description",
];

function pickVenueFields(body = {}) {
    const picked = {};
    for (const field of ALLOWED_VENUE_FIELDS) {
        if (body && body[field] !== undefined) {
            picked[field] = body[field];
        }
    }
    return picked;
}

/**
 * Create venue
 */
export const createVenue = async (req, res, next) => {
    try {
        const venuePayload = pickVenueFields(req.body);
        const { name, address, city, state, country } = venuePayload;
        const geoResult = await geocodeLocation({ name, address, city, state, country });

        const venue = await Venue.create({
            ...venuePayload,
            coordinates: geoResult?.coordinates || null,
            locationAccuracy: geoResult?.accuracy || "approximate",
            createdBy: req.user._id,
        });

        return res.status(201).json(new ApiResponse(201, { venue, reused: false }, "Venue created successfully"));
    } catch (err) {
        if (err.code === 11000) {
            try {
                const venuePayload = pickVenueFields(req.body);
                const { name, address, city, state, country } = venuePayload;
                const existingVenue = await Venue.findOne({
                    name,
                    address,
                    createdBy: req.user._id,
                });
                if (existingVenue && existingVenue.isArchived) {
                    Object.assign(existingVenue, {
                        ...venuePayload,
                        isArchived: false,
                    });
                    const geoResult = await geocodeLocation({ name, address, city, state, country });
                    existingVenue.coordinates = geoResult?.coordinates || null;
                    existingVenue.locationAccuracy = geoResult?.accuracy || "approximate";
                    await existingVenue.save();
                    return res.status(201).json(
                        new ApiResponse(201, { venue: existingVenue, reused: false }, "Venue restored and updated successfully")
                    );
                }
                return res.status(200).json(new ApiResponse(200, { venue: existingVenue, reused: true }, "Venue already exists"));
            } catch (innerErr) {
                next(innerErr);
            }
        } else {
            next(err);
        }
    }
};

/**
 * Get my venues
 */
export const getMyVenues = async (req, res, next) => {
    try {
        const venues = await Venue.find({
            createdBy: req.user._id,
            isArchived: false,
        }).sort({ createdAt: -1 });

        return res.status(200).json(new ApiResponse(200, venues, "Venues retrieved successfully"));
    } catch (err) {
        next(err);
    }
};

export const updateVenue = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid venue ID");
        }

        const venue = await Venue.findById(req.params.id);

        if (!venue || venue.isArchived) {
            throw new ApiError(404, "Venue not found");
        }

        if (venue.createdBy.toString() !== req.user._id.toString()) {
            throw new ApiError(403, "Unauthorized to update this venue");
        }

        const venuePatch = pickVenueFields(req.body);
        Object.assign(venue, venuePatch);

        const geoResult = await geocodeLocation({
            name: venue.name,
            address: venue.address,
            city: venue.city,
            state: venue.state,
            country: venue.country,
        });

        venue.coordinates = geoResult?.coordinates || null;
        venue.locationAccuracy = geoResult?.accuracy || "approximate";

        await venue.save();

        await Event.updateMany(
            {
                "location.physical.venueId": venue._id,
                date: { $gte: new Date() },
                isDeleted: false,
            },
            {
                $set: {
                    "location.physical.venueSnapshot": {
                        name: venue.name,
                        address: venue.address,
                        city: venue.city,
                        state: venue.state,
                        country: venue.country,
                        coordinates: venue.coordinates,
                        parking: venue.parking,
                        entryNotes: venue.entryNotes,
                    },
                },
            }
        );

        return res.status(200).json(new ApiResponse(200, venue, "Venue updated successfully"));
    } catch (error) {
        next(error);
    }
};

export const deleteVenue = async (req, res, next) => {
    try {
        if (!isStrictObjectId(req.params.id)) {
            throw new ApiError(400, "Invalid venue ID");
        }

        const venue = await Venue.findById(req.params.id);
        if (!venue || venue.isArchived) {
            throw new ApiError(404, "Venue not found");
        }
        if (venue.createdBy.toString() !== req.user._id.toString()) {
            throw new ApiError(403, "Unauthorized to delete this venue");
        }
        venue.isArchived = true;
        await venue.save();
        return res.status(200).json(new ApiResponse(200, { id: venue._id }, "Venue removed successfully"));
    } catch (error) {
        next(error);
    }
};
