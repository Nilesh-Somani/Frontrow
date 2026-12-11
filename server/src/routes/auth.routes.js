import express from "express";
import {
    login,
    register,
    logout,
    checkAvailability,
    verify2FALogin,
    getSuspensionStatus,
    submitSuspensionAppeal,
} from "../controllers/auth.controller.js";
import {
    getOAuthProviders,
    initiateOAuth,
    handleOAuthCallback,
    exchangeOAuthCode,
    verifyConnectOtp,
    resendConnectOtp,
} from "../controllers/oauth.controller.js";
import {
    generatePasskeyAuthenticationOptions,
    verifyPasskeyAuthentication,
} from "../controllers/passkey.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { validateLogin, validateRegister } from "../middleware/validation.middleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
    loginRateLimiter,
    registerRateLimiter,
    twoFactorRateLimiter,
    usernameAvailabilityLimiter,
} from "../middleware/securityGateway.middleware.js";

const router = express.Router();

router.post("/login", loginRateLimiter, asyncHandler(validateLogin), login);
router.post("/verify-2fa", twoFactorRateLimiter, verify2FALogin);
router.post("/register", registerRateLimiter, asyncHandler(validateRegister), register);
router.post("/logout", protect, logout);
router.get("/check-availability", usernameAvailabilityLimiter, checkAvailability);
router.get("/check-username", usernameAvailabilityLimiter, checkAvailability);
router.get("/suspension-status", getSuspensionStatus);
router.post("/suspension-appeal", loginRateLimiter, submitSuspensionAppeal);

// OAuth 2.0 Authentication (Google)
router.get("/oauth/providers", getOAuthProviders);
router.post("/oauth/exchange", loginRateLimiter, exchangeOAuthCode);
router.post("/oauth/verify-connect-otp", loginRateLimiter, verifyConnectOtp);
router.post("/oauth/resend-connect-otp", loginRateLimiter, resendConnectOtp);
router.get("/oauth/:provider/callback", loginRateLimiter, handleOAuthCallback);
router.get("/oauth/:provider/mode/:mode/role/:role", loginRateLimiter, initiateOAuth);
router.get("/oauth/:provider/mode/:mode", loginRateLimiter, initiateOAuth);
router.get("/oauth/:provider", loginRateLimiter, initiateOAuth);

// Passkey (WebAuthn) Authentication — public endpoints for login flow
router.get("/passkey/authentication-options", loginRateLimiter, generatePasskeyAuthenticationOptions);
router.post("/passkey/authenticate", loginRateLimiter, verifyPasskeyAuthentication);

export default router;
