import express from "express";
import {
    getEventDraft,
    saveEventDraft,
    deleteEventDraft,
} from "../controllers/eventDraft.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/permission.middleware.js";

const router = express.Router();

router.use(protect);
router.use(requirePermission("events_create"));

router.get("/", getEventDraft);
router.post("/", saveEventDraft);
router.delete("/", deleteEventDraft);

export default router;
