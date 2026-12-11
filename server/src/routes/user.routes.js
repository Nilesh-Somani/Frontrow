// server/src/routes/user.routes.js
import express from "express";
import { protect } from "../middleware/auth.middleware.js";
import { optionalAuth } from "../middleware/optionalAuth.middleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validateUserProfile, validatePassword } from "../middleware/validation.middleware.js";
import { passwordUpdateLimiter, twoFactorRateLimiter } from "../middleware/securityGateway.middleware.js";
import {
    getMe,
    getPublicProfile,
    updateProfile,
    useAvatarVersion,
    deleteAvatarVersion,
    updateSettings,
    updateOrganizerProfile,
    updatePassword,
    setupTwoFactor,
    verifyTwoFactor,
    disableTwoFactor,
    updateTwoFactor,
    getSessions,
    revokeSession,
    revokeOtherSessions,
    sessionHeartbeat,
    getBilling,
    updateBilling,
    getSavedAddresses,
    addSavedAddress,
    updateSavedAddress,
    setDefaultSavedAddress,
    removeSavedAddress,
    getSavedEvents,
    toggleSavedEvent,
    getUserActivity,
    getOrganizerActivity,
    getOrganizerApplicationDraft,
    saveOrganizerApplicationDraft,
    clearOrganizerApplicationDraft,
    getOrganizerPayoutPreferences,
    updateOrganizerPayoutPreferences,
} from "../controllers/user.controller.js";
import {
    generatePasskeyRegistrationOptions,
    verifyPasskeyRegistration,
    getPasskeys,
    renamePasskey,
    removePasskey,
} from "../controllers/passkey.controller.js";
import { disconnectGoogleOAuth } from "../controllers/oauth.controller.js";

const router = express.Router();

// Self profile & settings routes only require valid authentication token (`protect`)
router.get("/me", protect, getMe);
router.get("/profile/:identifier", optionalAuth, getPublicProfile);
router.put("/profile", protect, asyncHandler(validateUserProfile), updateProfile);
router.put("/profile/avatar/:versionId", protect, useAvatarVersion);
router.delete("/profile/avatar/:versionId", protect, deleteAvatarVersion);
router.put("/settings", protect, updateSettings);
router.put("/password", protect, passwordUpdateLimiter, asyncHandler(validatePassword), updatePassword);
router.put("/organizer", protect, updateOrganizerProfile);

// Real 2FA TOTP Routes (Section 17)
router.post("/security/2fa/setup", protect, setupTwoFactor);
router.post("/security/2fa/verify", protect, twoFactorRateLimiter, verifyTwoFactor);
router.post("/security/2fa/disable", protect, disableTwoFactor);
router.put("/security/2fa", protect, updateTwoFactor);

// Passkey (WebAuthn) Management Routes
router.get("/security/passkeys", protect, getPasskeys);
router.get("/security/passkeys/registration-options", protect, generatePasskeyRegistrationOptions);
router.post("/security/passkeys/register", protect, verifyPasskeyRegistration);
router.put("/security/passkeys/:id", protect, renamePasskey);
router.delete("/security/passkeys/:id", protect, removePasskey);

// Active Sessions Routes (Section 18)
router.get("/sessions", protect, getSessions);
router.post("/sessions/heartbeat", protect, sessionHeartbeat);
router.delete("/sessions/other", protect, revokeOtherSessions);
router.delete("/sessions/:sessionId", protect, revokeSession);

// OAuth Connected Accounts
router.post("/oauth/google/disconnect", protect, disconnectGoogleOAuth);

// Billing Information (Section 16)
router.get("/billing", protect, getBilling);
router.put("/billing", protect, updateBilling);

// Saved Addresses Routes (Labeled & Default Address Book)
router.get("/addresses", protect, getSavedAddresses);
router.post("/addresses", protect, addSavedAddress);
router.put("/addresses/:id", protect, updateSavedAddress);
router.put("/addresses/:id/default", protect, setDefaultSavedAddress);
router.delete("/addresses/:id", protect, removeSavedAddress);

// Saved Events / Bookmarks & Recent Activity
router.get("/saved-events", protect, getSavedEvents);
router.post("/saved-events/:eventId", protect, toggleSavedEvent);
router.delete("/saved-events/:eventId", protect, toggleSavedEvent);
router.get("/activity", protect, getUserActivity);
router.get("/organizer/activity", protect, getOrganizerActivity);

// Organizer Application Draft & Payout Preferences
router.get("/organizer-application/draft", protect, getOrganizerApplicationDraft);
router.put("/organizer-application/draft", protect, saveOrganizerApplicationDraft);
router.delete("/organizer-application/draft", protect, clearOrganizerApplicationDraft);
router.get("/organizer/payout", protect, getOrganizerPayoutPreferences);
router.put("/organizer/payout", protect, updateOrganizerPayoutPreferences);

export default router;
