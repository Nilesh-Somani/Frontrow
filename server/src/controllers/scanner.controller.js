import crypto from "crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import ScannerAccess from "../models/ScannerAccess.js";
import Event from "../models/Event.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { isStrictObjectId } from "../utils/objectId.js";

function generateReadablePasscode(length = 8) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = crypto.randomBytes(length);
    let out = "";
    for (let i = 0; i < length; i++) {
        out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
}

function buildAccessCode(prefix = "gate") {
    const slug = String(prefix || "gate")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .slice(0, 8) || "gate";
    const rand = crypto.randomBytes(3).toString("hex");
    return `scan_${slug}_${rand}`;
}

function serializeScanner(doc) {
    const obj = doc.toObject ? doc.toObject() : { ...doc };
    delete obj.passcodeHash;
    obj.isExpired = Boolean(obj.expiresAt && new Date(obj.expiresAt) <= new Date());
    return obj;
}

export const listOrganizerScanners = async (req, res, next) => {
    try {
        if (req.user.isScannerAccount) {
            throw new ApiError(403, "Scanner staff accounts cannot manage other scanner accounts");
        }
        const query = req.user.role === "headAdmin" ? {} : { organizer: req.user._id };
        const scanners = await ScannerAccess.find(query)
            .populate("event", "title slug date startTime timezone")
            .sort({ createdAt: -1 });

        return res.status(200).json(
            new ApiResponse(
                200,
                { scanners: scanners.map(serializeScanner) },
                "Gate scanner accounts fetched successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const createOrganizerScanners = async (req, res, next) => {
    try {
        if (req.user.isScannerAccount) {
            throw new ApiError(403, "Scanner staff accounts cannot create scanner accounts");
        }

        const {
            name,
            gateLabel = "",
            gates,
            scope = "temporary",
            eventId,
            expiresAt,
            expiresHours = 24,
            customAccessCode,
            passcode,
        } = req.body || {};

        if (!["temporary", "permanent"].includes(scope)) {
            throw new ApiError(400, "Scanner scope must be 'temporary' or 'permanent'");
        }

        let resolvedEvent = null;
        let resolvedExpiry = null;

        if (scope === "temporary") {
            if (!eventId || !isStrictObjectId(eventId)) {
                throw new ApiError(400, "A valid eventId is required for temporary event scanner access");
            }
            const evQuery =
                req.user.role === "headAdmin"
                    ? { _id: eventId, isDeleted: false }
                    : { _id: eventId, organizer: req.user._id, isDeleted: false };
            resolvedEvent = await Event.findOne(evQuery).select("_id title date startsAt endsAt durationHours");
            if (!resolvedEvent) {
                throw new ApiError(404, "Event not found or you do not own this event");
            }

            if (expiresAt) {
                const parsedExp = new Date(expiresAt);
                if (isNaN(parsedExp.getTime())) {
                    throw new ApiError(400, "Invalid expiration timestamp");
                }
                resolvedExpiry = parsedExp;
            } else {
                const baseTime = Math.max(
                    Date.now(),
                    new Date(resolvedEvent.endsAt || resolvedEvent.startsAt || resolvedEvent.date || Date.now()).getTime()
                );
                const hours = Math.min(24 * 30, Math.max(1, Number(expiresHours) || 24));
                resolvedExpiry = new Date(baseTime + hours * 3600 * 1000);
            }
        }

        const gateList =
            Array.isArray(gates) && gates.length > 0
                ? gates.slice(0, 20).map((g, idx) => ({
                      name: typeof g === "string" ? g.trim() : String(g?.name || `Gate Staff ${idx + 1}`).trim(),
                      gateLabel: typeof g === "string" ? g.trim() : String(g?.gateLabel || g?.name || `Gate ${idx + 1}`).trim(),
                  }))
                : [
                      {
                          name: String(name || gateLabel || "Gate Scanner").trim(),
                          gateLabel: String(gateLabel || name || "Main Gate").trim(),
                      },
                  ];

        if (gateList.some((g) => !g.name)) {
            throw new ApiError(400, "Scanner name or gate label is required");
        }

        if (passcode && String(passcode).trim().length < 6) {
            throw new ApiError(400, "Passcode must be at least 6 characters");
        }

        const created = [];
        for (let i = 0; i < gateList.length; i++) {
            const g = gateList[i];
            const rawPasscode = passcode ? String(passcode).trim() : generateReadablePasscode(8);
            const passcodeHash = await bcrypt.hash(rawPasscode, 10);

            let accessCode =
                i === 0 && gateList.length === 1 && customAccessCode
                    ? String(customAccessCode).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "")
                    : buildAccessCode(g.gateLabel || g.name);

            if (!accessCode || accessCode.length < 4) {
                accessCode = buildAccessCode(g.gateLabel || g.name);
            }

            // Ensure unique accessCode
            while (await ScannerAccess.exists({ accessCode })) {
                accessCode = buildAccessCode(g.gateLabel || g.name);
            }

            const doc = await ScannerAccess.create({
                organizer: req.user._id,
                name: g.name,
                gateLabel: g.gateLabel,
                accessCode,
                passcodeHash,
                scope,
                event: resolvedEvent?._id || null,
                expiresAt: resolvedExpiry,
                isActive: true,
            });

            if (resolvedEvent) {
                await doc.populate("event", "title slug date startTime timezone");
            }

            created.push({
                ...serializeScanner(doc),
                plainPasscode: rawPasscode,
            });
        }

        return res.status(201).json(
            new ApiResponse(
                201,
                {
                    scanner: created[0],
                    scanners: created,
                },
                `Created ${created.length} gate scanner account${created.length > 1 ? "s" : ""}`
            )
        );
    } catch (error) {
        next(error);
    }
};

export const updateOrganizerScanner = async (req, res, next) => {
    try {
        if (req.user.isScannerAccount) {
            throw new ApiError(403, "Scanner staff accounts cannot modify scanner settings");
        }

        const { id } = req.params;
        if (!isStrictObjectId(id)) {
            throw new ApiError(400, "Invalid scanner ID");
        }

        const query =
            req.user.role === "headAdmin"
                ? { _id: id }
                : { _id: id, organizer: req.user._id };

        const scanner = await ScannerAccess.findOne(query);
        if (!scanner) {
            throw new ApiError(404, "Gate scanner account not found");
        }

        const { isActive, name, gateLabel, expiresAt, regeneratePasscode, passcode } = req.body || {};
        let newPlainPasscode = null;

        if (typeof isActive === "boolean") {
            scanner.isActive = isActive;
            scanner.revokedAt = isActive ? null : new Date();
        }
        if (typeof name === "string" && name.trim()) {
            scanner.name = name.trim().slice(0, 80);
        }
        if (typeof gateLabel === "string") {
            scanner.gateLabel = gateLabel.trim().slice(0, 60);
        }
        if (expiresAt !== undefined && scanner.scope === "temporary") {
            const parsed = expiresAt ? new Date(expiresAt) : null;
            if (parsed && isNaN(parsed.getTime())) {
                throw new ApiError(400, "Invalid expiry date");
            }
            scanner.expiresAt = parsed;
        }
        if (regeneratePasscode || (typeof passcode === "string" && passcode.trim().length >= 6)) {
            newPlainPasscode = passcode ? passcode.trim() : generateReadablePasscode(8);
            scanner.passcodeHash = await bcrypt.hash(newPlainPasscode, 10);
        }

        await scanner.save();
        await scanner.populate("event", "title slug date startTime timezone");

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    scanner: {
                        ...serializeScanner(scanner),
                        ...(newPlainPasscode ? { plainPasscode: newPlainPasscode } : {}),
                    },
                },
                "Gate scanner updated successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

export const deleteOrganizerScanner = async (req, res, next) => {
    try {
        if (req.user.isScannerAccount) {
            throw new ApiError(403, "Scanner staff accounts cannot delete scanner accounts");
        }

        const { id } = req.params;
        if (!isStrictObjectId(id)) {
            throw new ApiError(400, "Invalid scanner ID");
        }

        const query =
            req.user.role === "headAdmin"
                ? { _id: id }
                : { _id: id, organizer: req.user._id };

        const deleted = await ScannerAccess.findOneAndDelete(query);
        if (!deleted) {
            throw new ApiError(404, "Gate scanner account not found");
        }

        return res.status(200).json(
            new ApiResponse(200, { deletedId: id }, "Gate scanner access revoked and removed")
        );
    } catch (error) {
        next(error);
    }
};
