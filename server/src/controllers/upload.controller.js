import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import cloudinary from "../config/cloudinary.js";
import User from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

function isCloudinaryConfigured() {
    const name = process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_NAME;
    const key = process.env.CLOUDINARY_API_KEY;
    const secret = process.env.CLOUDINARY_API_SECRET;
    return Boolean(
        name &&
            key &&
            secret &&
            !String(name).includes("your_cloudinary") &&
            !String(key).includes("your_cloudinary") &&
            !String(secret).includes("your_cloudinary")
    );
}

/**
 * =========================================================
 * UPLOAD IMAGE TO CLOUDINARY (WITH DISK FALLBACK)
 * Computes SHA-256 hash and deduplicates avatar uploads.
 * Authenticated users
 * =========================================================
 */
export const uploadImage = async (req, res, next) => {
    try {
        if (!req.file) {
            throw new ApiError(400, "No image file provided");
        }

        const folder = String(req.query.folder || "events");
        const hash = crypto.createHash("sha256").update(req.file.buffer).digest("hex");

        // Duplicate prevention for avatar uploads: reuse existing URL from user's avatarHistory
        if (folder === "avatars" && req.user?._id) {
            const currentUser = await User.findById(req.user._id).select("profile.avatar profile.avatarHistory");
            const existing = currentUser?.profile?.avatarHistory?.find((item) => item.hash === hash && item.url);
            if (existing) {
                return res.status(200).json(
                    new ApiResponse(
                        200,
                        {
                            url: existing.url,
                            publicId: existing.publicId || "",
                            hash,
                            duplicate: true,
                        },
                        "Duplicate image detected — reused existing avatar from your history"
                    )
                );
            }
        }

        if (isCloudinaryConfigured()) {
            try {
                const uploadResult = await new Promise((resolve, reject) => {
                    cloudinary.uploader
                        .upload_stream(
                            {
                                folder,
                                resource_type: "image",
                            },
                            (error, result) => {
                                if (error) reject(error);
                                else resolve(result);
                            }
                        )
                        .end(req.file.buffer);
                });

                return res.status(201).json(
                    new ApiResponse(
                        201,
                        { url: uploadResult.secure_url, publicId: uploadResult.public_id, hash, duplicate: false },
                        "Image uploaded successfully"
                    )
                );
            } catch {
                // Fall through to deterministic disk fallback
            }
        }

        // Fallback to local persistent disk storage in server/uploads/
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });

        const ext = (req.file.mimetype.split("/")[1] || "jpg").replace(/[^a-zA-Z0-9]/g, "") || "jpg";
        const uniqueFilename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
        const targetPath = path.join(UPLOADS_DIR, uniqueFilename);

        fs.writeFileSync(targetPath, req.file.buffer);

        const fileUrl = `/uploads/${uniqueFilename}`;
        return res.status(201).json(
            new ApiResponse(
                201,
                { url: fileUrl, publicId: uniqueFilename, hash, duplicate: false },
                "Image uploaded successfully"
            )
        );
    } catch (error) {
        next(error);
    }
};

/**
 * =========================================================
 * DELETE IMAGE FROM CLOUDINARY OR LOCAL UPLOADS
 * =========================================================
 */
export const deleteImage = async (req, res, next) => {
    try {
        const { publicId } = req.body || {};

        if (!publicId || typeof publicId !== "string") {
            throw new ApiError(400, "publicId is required");
        }

        const rawId = publicId.trim();
        const safeFilename = path.basename(rawId.replace(/^\/+uploads\//, ""));
        const isLocalReference = rawId.startsWith("/uploads/") || (!rawId.includes("/") && safeFilename === rawId);

        if (safeFilename && safeFilename !== "." && safeFilename !== "..") {
            const localPath = path.resolve(UPLOADS_DIR, safeFilename);
            if (localPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(localPath)) {
                fs.unlinkSync(localPath);
                return res.status(200).json(new ApiResponse(200, {}, "Image deleted successfully"));
            }
        }

        if (!isLocalReference && isCloudinaryConfigured()) {
            try {
                await cloudinary.uploader.destroy(rawId);
            } catch (cloudErr) {
                // If Cloudinary fails on a non-existent or invalid ID, don't crash if local fallback
                console.warn("[Upload] Cloudinary destroy warning:", cloudErr?.message || cloudErr);
            }
        }

        return res.status(200).json(new ApiResponse(200, {}, "Image deleted successfully"));
    } catch (error) {
        next(error);
    }
};
