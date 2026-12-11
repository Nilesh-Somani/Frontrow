// server/src/routes/category.routes.js

import express from "express";
import {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    deleteCategory,
    reviewCategoryScope,
} from "../controllers/category.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { optionalAuth } from "../middleware/optionalAuth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = express.Router();

/**
 * =========================
 * Public & Authenticated Category Routes
 * =========================
 */

// Get categories (optionalAuth includes organizer's own custom categories)
router.get("/", optionalAuth, getAllCategories);

// Get single category by ID
router.get("/:id", optionalAuth, getCategoryById);

// Create category (requires categories_create)
router.post("/", protect, requirePermission("categories_create"), createCategory);

/**
 * =========================
 * Category Management Routes
 * =========================
 */

// Review custom category scope (approve globally vs keep scoped to organizer/event)
router.patch("/:id/review", protect, requirePermission("categories_manage"), reviewCategoryScope);

// Update category
router.put("/:id", protect, requirePermission("categories_edit"), updateCategory);

// Delete category
router.delete("/:id", protect, requirePermission("categories_delete"), deleteCategory);

export default router;
