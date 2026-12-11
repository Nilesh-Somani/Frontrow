import express from "express";
import { createVenue, getMyVenues, updateVenue, deleteVenue } from "../controllers/venue.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import {
    requireAnyPermission,
} from "../middleware/permission.middleware.js";

const router = express.Router();

router.post("/", protect, requireAnyPermission(["events_create", "events_edit", "events_manage"]), createVenue);
router.get("/mine", protect, requireAnyPermission(["events_create", "events_edit", "events_manage"]), getMyVenues);
router.put("/:id", protect, requireAnyPermission(["events_create", "events_edit", "events_manage"]), updateVenue);
router.delete("/:id", protect, requireAnyPermission(["events_create", "events_edit", "events_delete", "events_manage"]), deleteVenue);

export default router;
