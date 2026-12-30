import multer from "multer";
import { logError } from "../utils/logError.js";
import { ApiError } from "../utils/ApiError.js";

export const errorHandler = async (err, req, res, next) => {
    let error = err;

    // Normalize common operational errors before wrapping into ApiError
    if (!(error instanceof ApiError)) {
        if (error instanceof multer.MulterError || error?.name === "MulterError") {
            const msg =
                error.code === "LIMIT_FILE_SIZE"
                    ? "Uploaded file exceeds the maximum allowed size"
                    : error.message || "File upload failed";
            error = new ApiError(400, msg);
        } else if (
            error?.message === "Only image files are allowed" ||
            error?.message === "Documents must be PDF, JPG, or PNG files"
        ) {
            error = new ApiError(400, error.message);
        } else if (error?.name === "CastError") {
            error = new ApiError(400, `Invalid ${error.path || "resource"} identifier`);
        } else if (error?.code === 11000) {
            const dupField = Object.keys(error.keyPattern || error.keyValue || {})[0];
            const msg = dupField
                ? `Duplicate value for ${dupField}`
                : "Resource already exists";
            error = new ApiError(409, msg);
        } else if (error?.name === "ValidationError" && error?.errors) {
            const details = Object.values(error.errors)
                .map((item) => item?.message)
                .filter(Boolean);
            error = new ApiError(400, details.join("; ") || "Validation failed", details);
        } else if (error?.name === "JsonWebTokenError" || error?.name === "TokenExpiredError") {
            error = new ApiError(401, "Invalid or expired authentication token");
        } else {
            const statusCode = error?.statusCode || 500;
            const message = error?.message || "Something went wrong";
            error = new ApiError(statusCode, message);
        }
    }

    // Log errors for debugging (500+ or explicitly marked)
    if (error.statusCode >= 500 || error.log === true) {
        await logError(error, req, {
            controller: error.controller,
            service: error.service,
        });
    }

    // Send structured error response
    const isProduction = process.env.NODE_ENV === "production";
    const safeMessage =
        isProduction && error.statusCode >= 500
            ? "Internal server error"
            : error.message;

    return res.status(error.statusCode).json({
        success: false,
        message: safeMessage,
        errors: error.errors || [],
        ...(process.env.NODE_ENV === "development" && { stack: error.stack }),
    });
};
