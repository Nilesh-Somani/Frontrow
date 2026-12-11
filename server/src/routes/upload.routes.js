import express from "express";
import { uploadImage, deleteImage } from "../controllers/upload.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { upload } from "../middleware/multer.middleware.js";
import { uploadRateLimiter } from "../middleware/securityGateway.middleware.js";

const router = express.Router();

/**
 * Upload / Delete single image (available to any authenticated user for avatars, organizer docs, or events)
 */
router.post(
    "/image",
    protect,
    uploadRateLimiter,
    upload.single("image"),
    uploadImage
);

router.delete(
    "/image",
    protect,
    deleteImage
);

export default router;
