import { Link, useNavigate, useLocation, useParams } from "react-router-dom";
import { useState, useEffect, useMemo, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { startAuthentication } from "@simplewebauthn/browser";
import {
  login,
  register,
  verify2FALogin,
  getPasskeyAuthenticationOptions,
  authenticateWithPasskey,
  checkEmailAvailability,
  checkUserIdAvailability,
} from "../store/auth/authSlice";
import {
  AuthUserIcon,
  BrandIcon,
  OrganizerIcon,
  GoogleIcon,
  KeyIcon,
  LockIcon,
  CheckIcon,
  CloseIcon,
} from "../components/Icon";
import api, { API_BASE_URL } from "../api/axios";
import { Form, Input, Textarea, Toast, Button } from "../ui";
import PasswordStrengthMeter from "../components/PasswordStrengthMeter";
import { usePreferences } from "../hooks/usePreferences";
import { validateUsername, normalizeUsername } from "../utils/usernameValidation";
import { usePageTitle } from "../hooks/usePageTitle";
import { buildAuthUrl, parseAuthUrl } from "../utils/routeUtils";

const normalizedApiOrigin = API_BASE_URL.replace(/\/+$/, "").replace(/\/api$/i, "");

const runAvailabilityCheck = ({
  value,
  isValid,
  setChecking,
  setShowAvailable,
  action,
  resetAction,
  dispatch
}) => {
  if (!isValid) {
    if (resetAction) dispatch(resetAction);
    return;
  }

  const debounce = setTimeout(async () => {
    setChecking(true);
    setShowAvailable(false);

    const result = await dispatch(action(value));

    setChecking(false);

    if (result.payload === true) {
      setShowAvailable(true);
      setTimeout(() => setShowAvailable(false), 500);
    }
  }, 500);

  return () => clearTimeout(debounce);
};

export default function Auth() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { language, currency, timezone, theme, dateFormat } = usePreferences();

  const { loading, error } = useSelector((state) => state.auth);
  const { availability } = useSelector((state) => state.auth);

  // where user came from (protected route)
  const from = location.state?.from;

  const { mode: routeMode, recoveryToken: routeRecoveryToken } = useParams();
  const parsedAuthUrl = useMemo(
    () => parseAuthUrl(location.pathname, location.search),
    [location.pathname, location.search]
  );
  const mode = routeMode || parsedAuthUrl.mode || "signin";
  const activeRecoveryToken = routeRecoveryToken || parsedAuthUrl.recoveryToken;
  const isSignIn = mode === "signin";

  const pageTitle = mode === "signup" ? "Sign Up" : mode === "2fa" ? "Two-Factor Verification" : "Sign In";
  usePageTitle(pageTitle);

  // Convert any legacy /auth?mode=...&oauthError=...&recoveryToken=... query strings to beautified semantic paths
  useEffect(() => {
    if (parsedAuthUrl.hadLegacyQuery) {
      const targetUrl = buildAuthUrl({
        mode: parsedAuthUrl.mode,
        errorType: parsedAuthUrl.errorType,
        provider: parsedAuthUrl.provider,
        recoveryToken: parsedAuthUrl.recoveryToken,
      });
      navigate(targetUrl, { replace: true, state: location.state });
    }
  }, [parsedAuthUrl, navigate, location.state]);

  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");

  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [role, setRole] = useState("user");

  const [checkingEmail, setCheckingEmail] = useState(false);
  const [checkingUserId, setCheckingUserId] = useState(false);
  const [showEmailAvailable, setShowEmailAvailable] = useState(false);
  const [showUserIdAvailable, setShowUserIdAvailable] = useState(false);
  const [toast, setToast] = useState(null);

  // 2FA Challenge State
  const [challenge2FA, setChallenge2FA] = useState(null); // { tempToken }
  const [authTotp, setAuthTotp] = useState("");
  const [oauthProviders, setOauthProviders] = useState(null);
  const oauthError = parsedAuthUrl.errorMessage || "";

  // Passkey Sign-In State
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeyError, setPasskeyError] = useState("");

  // Suspended Account & Recovery Appeal State
  const [suspensionInfo, setSuspensionInfo] = useState(null);
  const [appealMessage, setAppealMessage] = useState("");
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealError, setAppealError] = useState("");
  const [appealFeedback, setAppealFeedback] = useState("");
  const activeUserIdRequestRef = useRef(null);

  // Capture ACCOUNT_SUSPENDED 403 payload from login / 2FA / passkey endpoints while on Auth page
  useEffect(() => {
    const interceptorId = api.interceptors.response.use(
      (response) => response,
      (err) => {
        if (
          err?.response?.status === 403 &&
          err?.response?.data?.code === "ACCOUNT_SUSPENDED" &&
          err?.response?.data?.data
        ) {
          setSuspensionInfo(err.response.data.data);
          setAppealError("");
          setAppealFeedback("");
        }
        return Promise.reject(err);
      }
    );
    return () => {
      api.interceptors.response.eject(interceptorId);
    };
  }, []);

  // Load suspension details if redirected back from Google OAuth with /recovery/:recoveryToken or legacy ?recoveryToken=...
  useEffect(() => {
    const token = activeRecoveryToken;
    if (!token) return;
    let active = true;
    api
      .get("/auth/suspension-status", { params: { recoveryToken: token } })
      .then((res) => {
        if (!active) return;
        const data = res.data?.data;
        if (data) {
          setSuspensionInfo({ ...data, recoveryToken: token });
          setAppealError("");
        }
      })
      .catch((err) => {
        if (!active) return;
        setAppealError(
          err.response?.data?.message || "Your recovery session has expired. Please sign in again."
        );
      });
    return () => {
      active = false;
    };
  }, [activeRecoveryToken]);

  useEffect(() => {
    let active = true;
    api
      .get("/auth/oauth/providers")
      .then((res) => {
        if (!active) return;
        const providers = res.data?.data?.providers || res.data?.providers || null;
        setOauthProviders(providers);
      })
      .catch(() => {
        // Default safely while checking or if status check fails
      });
    return () => {
      active = false;
    };
  }, []);

  const showGoogleOAuth = oauthProviders?.google?.enabled !== false;

  const handleOAuthStart = (provider) => {
    const authMode = isSignIn ? "signin" : "signup";
    const targetRole = isSignIn ? "user" : role;
    window.location.href = `${normalizedApiOrigin}/api/auth/oauth/${provider}/mode/${authMode}/role/${targetRole}`;
  };

  const handlePasskeySignIn = async () => {
    setPasskeyError("");
    if (typeof window === "undefined" || !window.PublicKeyCredential) {
      setPasskeyError("Passkeys are not supported in this browser.");
      return;
    }

    setPasskeyLoading(true);
    try {
      const cleanId = identifier.trim() || undefined;
      const optionsPayload = await dispatch(getPasskeyAuthenticationOptions(cleanId)).unwrap();
      const { challengeToken, _userId, ...optionsJSON } = optionsPayload || {};
      const credential = await startAuthentication({ optionsJSON });
      const result = await dispatch(
        authenticateWithPasskey({ credential, challengeToken })
      ).unwrap();
      const loggedUser = result?.user || result;
      handlePostLoginRedirect(loggedUser);
    } catch (err) {
      if (err?.name === "NotAllowedError" || err?.name === "AbortError") {
        setPasskeyError("Passkey verification was cancelled or timed out.");
      } else {
        setPasskeyError(
          typeof err === "string"
            ? err
            : err?.message || "Passkey authentication failed."
        );
      }
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleSubmitSuspensionAppeal = async (e) => {
    e.preventDefault();
    setAppealError("");
    setAppealFeedback("");

    const trimmed = appealMessage.trim();
    if (trimmed.length < 10 || trimmed.length > 1000) {
      setAppealError("Please provide an explanation between 10 and 1000 characters.");
      return;
    }
    if (!suspensionInfo?.recoveryToken) {
      setAppealError("Recovery session expired. Please attempt sign-in again.");
      return;
    }

    setAppealSubmitting(true);
    try {
      const res = await api.post("/auth/suspension-appeal", {
        recoveryToken: suspensionInfo.recoveryToken,
        message: trimmed,
      });
      const updated = res.data?.data || {};
      setSuspensionInfo((prev) => ({
        ...(prev || {}),
        ...updated,
        recoveryToken: prev?.recoveryToken,
      }));
      setAppealMessage("");
      setAppealFeedback(
        res.data?.message || "Your recovery appeal has been submitted and is pending administrator review."
      );
      setToast("Recovery appeal submitted for admin review");
    } catch (err) {
      setAppealError(
        err.response?.data?.message || "Failed to submit suspension appeal. Please try again."
      );
    } finally {
      setAppealSubmitting(false);
    }
  };

  const userIdVal = useMemo(() => {
    if (!userId) return { isValid: false, error: null, normalized: "" };
    return validateUsername(userId);
  }, [userId]);

  const canSubmit =
    isSignIn ||
    (
      firstName &&
      lastName &&
      email &&
      userId &&
      userIdVal.isValid &&
      password &&
      (!confirmPassword || password === confirmPassword) &&
      availability.email === true &&
      availability.userId === true
    );

  const handlePostLoginRedirect = (loggedUser) => {
    if (from) {
      const redirectTo =
        typeof from === "string"
          ? from
          : `${from.pathname || "/"}${from.search || ""}${from.hash || ""}`;
      navigate(redirectTo, { replace: true, state: from.state });
    } else {
      if (
        loggedUser.isScannerAccount ||
        loggedUser.role === "scanner"
      ) {
        navigate("/verify-ticket", { replace: true });
      } else if (
        loggedUser.role === "admin" ||
        loggedUser.role === "headAdmin"
      ) {
        navigate("/dashboard");
      } else if (loggedUser.role === "organizer") {
        if (loggedUser.organizerProfile?.status === "approved") {
          navigate("/dashboard");
        } else {
          setToast("Complete your organizer application to submit for admin approval");
          navigate("/organizer-application");
        }
      } else {
        navigate("/");
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isSignIn) {
      if (!firstName || !lastName || !email || !userId || !password) {
        return;
      }

      if (confirmPassword && password !== confirmPassword) {
        setToast("Passwords do not match");
        return;
      }

      if (availability.email !== true || availability.userId !== true) {
        return;
      }
    }

    const action = isSignIn
      ? login({ identifier, password })
      : register({
        firstName: firstName.trim(),
        middleName: middleName ? middleName.trim() : undefined,
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        userId: userIdVal.normalized || normalizeUsername(userId),
        password,
        role,
        preferences: {
          language,
          currency,
          timezone,
          theme,
          dateFormat,
        },
      });

    const result = await dispatch(action);

    if (result.meta.requestStatus !== "fulfilled") return;

    if (result.payload?.requires2FA) {
      setChallenge2FA({ tempToken: result.payload.tempToken });
      return;
    }

    const loggedUser = result.payload.user || result.payload;
    handlePostLoginRedirect(loggedUser);
  };

  const handleVerify2FASubmit = async (e) => {
    e.preventDefault();
    if (!authTotp || authTotp.length !== 6) return;

    const result = await dispatch(
      verify2FALogin({ tempToken: challenge2FA.tempToken, token: authTotp.trim() })
    );

    if (result.meta.requestStatus !== "fulfilled") return;

    const loggedUser = result.payload.user || result.payload;
    handlePostLoginRedirect(loggedUser);
  };

  useEffect(() => {
    return runAvailabilityCheck({
      value: email,
      isValid: email && email.includes("@") && email.includes("."),
      setChecking: setCheckingEmail,
      setShowAvailable: setShowEmailAvailable,
      action: checkEmailAvailability,
      resetAction: { type: "auth/resetEmailAvailability" },
      dispatch
    });
  }, [email, dispatch]);

  useEffect(() => {
    if (isSignIn || !userId) {
      dispatch({ type: "auth/resetUserIdAvailability" });
      return;
    }

    const val = validateUsername(userId);
    if (!val.isValid) {
      dispatch({ type: "auth/resetUserIdAvailability" });
      return;
    }

    const debounce = setTimeout(async () => {
      setCheckingUserId(true);
      setShowUserIdAvailable(false);
      const thunkPromise = dispatch(checkUserIdAvailability(val.normalized));
      activeUserIdRequestRef.current = thunkPromise;
      try {
        const result = await thunkPromise;
        if (result.payload?.available === true || result.payload === true) {
          setShowUserIdAvailable(true);
        }
      } catch {
        // Handled in extraReducers
      } finally {
        setCheckingUserId(false);
      }
    }, 350);

    return () => {
      clearTimeout(debounce);
      activeUserIdRequestRef.current?.abort?.();
    };
  }, [userId, isSignIn, dispatch]);

  const userIdBadge = (
    <div className="flex items-center">
      {checkingUserId && (
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1">
          <span className="inline-block w-2.5 h-2.5 rounded-full border-2 border-purple-600 border-t-transparent animate-spin"></span>
          Checking...
        </span>
      )}
      {!checkingUserId && availability.userId === true && userIdVal.isValid && (
        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1">
          <CheckIcon size={12} />
          <span>Available</span>
        </span>
      )}
      {!checkingUserId && availability.userId === false && userIdVal.isValid && (
        <span className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-2 py-0.5 rounded-md border border-red-200 dark:border-red-800 inline-flex items-center gap-1">
          <CloseIcon size={12} />
          <span>Taken</span>
        </span>
      )}
      {!checkingUserId && userId && !userIdVal.isValid && (
        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1">
          <CloseIcon size={12} />
          <span>Invalid</span>
        </span>
      )}
    </div>
  );

  const emailBadge = (
    <>
      {checkingEmail && (
        <span className="text-xs text-gray-400 dark:text-gray-500">
          Checking...
        </span>
      )}
      {showEmailAvailable && (
        <span className="text-xs text-green-600 dark:text-green-400 font-semibold">
          Available
        </span>
      )}
      {availability.email === false && !checkingEmail && (
        <span className="text-xs text-red-600 dark:text-red-400 font-semibold">
          Taken
        </span>
      )}
    </>
  );

  const userIdErrorText =
    userId && !userIdVal.isValid
      ? userIdVal.error
      : userId && userIdVal.isValid && availability.userId === false && !checkingUserId
      ? availability.userIdReason || "This username is already taken. Please choose another."
      : "";

  return (
    <div className="flex-1 bg-gray-50 dark:bg-gray-900 flex flex-col justify-center py-12 transition-colors">
      <div className="max-w-md w-full mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-linear-to-br from-purple-600 to-pink-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-md">
            <BrandIcon className="text-white" size={24} />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
            {suspensionInfo
              ? "Account Suspended"
              : challenge2FA
              ? "Two-Factor Authentication"
              : isSignIn
              ? "Welcome Back"
              : "Create Account"}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2 text-sm">
            {suspensionInfo
              ? "Review the reason below and submit an account recovery request"
              : challenge2FA
              ? "Enter the 6-digit code from your authenticator app"
              : isSignIn
              ? "Sign in to your Frontrow account"
              : "Join Frontrow and discover amazing events"}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-8 shadow-xs">
          {/* Suspended Account & Recovery Request Panel */}
          {suspensionInfo ? (
            <div className="space-y-5" role="region" aria-label="Account suspension details and recovery appeal">
              <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/80 dark:bg-rose-950/40 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800">
                    {suspensionInfo.suspended === false ? "Account Active" : "Suspended"}
                  </span>
                  {suspensionInfo.maskedEmail && (
                    <span className="text-xs font-mono text-gray-600 dark:text-gray-300">
                      {suspensionInfo.maskedEmail}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300">
                    Suspension Reason
                  </p>
                  <p className="text-sm text-rose-950 dark:text-rose-100 mt-0.5 leading-relaxed">
                    {suspensionInfo.reason || "Suspended by administrator"}
                  </p>
                </div>
                {suspensionInfo.suspendedAt && (
                  <p className="text-xs text-rose-700 dark:text-rose-300">
                    Suspended on{" "}
                    {new Date(suspensionInfo.suspendedAt).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                )}
              </div>

              {suspensionInfo.appealStatus === "pending" && (
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
                      Appeal Pending Review
                    </span>
                  </div>
                  <p className="text-xs text-amber-900 dark:text-amber-200">
                    Your suspension removal request has been received and is awaiting administrator review.
                  </p>
                  {suspensionInfo.appealMessage && (
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-gray-900/50 border border-amber-200/70 dark:border-amber-800/50 text-xs text-gray-700 dark:text-gray-300">
                      <span className="font-semibold block mb-0.5">Your Appeal:</span>
                      {suspensionInfo.appealMessage}
                    </div>
                  )}
                </div>
              )}

              {suspensionInfo.appealStatus === "rejected" && (
                <div className="p-4 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50/70 dark:bg-red-950/30 space-y-1.5">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-red-100 dark:bg-red-900/60 text-red-800 dark:text-red-200">
                    Previous Appeal Rejected
                  </span>
                  {suspensionInfo.adminNote ? (
                    <p className="text-xs text-red-900 dark:text-red-200">
                      <span className="font-semibold">Administrator note:</span> {suspensionInfo.adminNote}
                    </p>
                  ) : (
                    <p className="text-xs text-red-800 dark:text-red-300">
                      Your previous recovery request was not approved. You may submit a follow-up request below.
                    </p>
                  )}
                </div>
              )}

              {suspensionInfo.appealStatus === "approved" || suspensionInfo.suspended === false ? (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 text-sm text-emerald-900 dark:text-emerald-200">
                  Your account is active and restored. You can sign in normally now.
                </div>
              ) : null}

              {appealFeedback && (
                <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {appealFeedback}
                </div>
              )}
              {appealError && (
                <div className="p-3 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300">
                  {appealError}
                </div>
              )}

              {suspensionInfo.suspended !== false &&
                suspensionInfo.appealStatus !== "pending" &&
                suspensionInfo.appealStatus !== "approved" && (
                  <Form onSubmit={handleSubmitSuspensionAppeal} className="space-y-4">
                    <div>
                      <Textarea
                        label="Request Suspension Removal / Account Recovery"
                        name="suspension-appeal-message"
                        rows={4}
                        maxLength={1000}
                        value={appealMessage}
                        onChange={(val) => {
                          setAppealMessage(val);
                          if (appealError) setAppealError("");
                        }}
                        placeholder="Explain why your account should be reinstated (minimum 10 characters)..."
                        required
                      />
                      <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400 text-right">
                        {appealMessage.trim().length} / 1000 characters
                      </p>
                    </div>

                    <Button
                      type="submit"
                      fullWidth
                      size="lg"
                      loading={appealSubmitting}
                      loadingText="Submitting Appeal..."
                      disabled={appealSubmitting || appealMessage.trim().length < 10}
                    >
                      Submit Recovery Request
                    </Button>
                  </Form>
                )}

              <button
                type="button"
                onClick={() => {
                  setSuspensionInfo(null);
                  setAppealMessage("");
                  setAppealError("");
                  setAppealFeedback("");
                  if (activeRecoveryToken) {
                    navigate("/auth/signin", { replace: true });
                  }
                }}
                className="w-full text-center text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition cursor-pointer"
              >
                ← Back to sign in
              </button>
            </div>
          ) : challenge2FA ? (
            <Form className="space-y-6" onSubmit={handleVerify2FASubmit}>
              <div className="text-center py-2">
                <div className="w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300 flex items-center justify-center mx-auto mb-3">
                  <LockIcon size={22} />
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  A one-time verification code is required to access your account.
                </p>
              </div>

              <Input
                label="6-Digit Authenticator Code"
                type="text"
                maxLength={6}
                value={authTotp}
                onChange={(val) => setAuthTotp(val.replace(/\D/g, ""))}
                placeholder="123456"
                size="lg"
                inputClassName="text-center font-mono text-xl tracking-widest"
                autoFocus
                required
              />

              {error && <p className="text-sm text-red-600 dark:text-red-400 text-center font-medium">{error}</p>}

              <Button
                type="submit"
                fullWidth
                size="lg"
                loading={loading}
                loadingText="Verifying..."
                disabled={authTotp.length !== 6}
              >
                Verify & Sign In
              </Button>

              <button
                type="button"
                onClick={() => {
                  setChallenge2FA(null);
                  setAuthTotp("");
                }}
                className="w-full text-center text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition cursor-pointer"
              >
                ← Back to sign in
              </button>
            </Form>
          ) : (
            <Form className="space-y-6" onSubmit={handleSubmit}>
              {/* Toggle */}
              <div className="flex bg-gray-100 dark:bg-gray-700 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => navigate("/auth/signin")}
                  className={`flex-1 py-2 rounded-md transition cursor-pointer ${isSignIn
                    ? "bg-white dark:bg-gray-800 text-purple-600 dark:text-purple-400 shadow-xs font-semibold"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                    }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/auth/signup")}
                  className={`flex-1 py-2 rounded-md transition cursor-pointer ${!isSignIn
                    ? "bg-white dark:bg-gray-800 text-purple-600 dark:text-purple-400 shadow-xs font-semibold"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                    }`}
                >
                  Sign Up
                </button>
              </div>

              {/* Name (First - Middle - Last) */}
              {!isSignIn && (
                <div className="space-y-4">
                  <Input
                    type="text"
                    placeholder="First Name"
                    value={firstName}
                    onChange={setFirstName}
                    required
                    size="lg"
                    name="given-name"
                    autoComplete="given-name"
                  />
                  <Input
                    type="text"
                    placeholder="Middle Name (optional)"
                    value={middleName}
                    onChange={setMiddleName}
                    size="lg"
                    name="additional-name"
                    autoComplete="additional-name"
                  />
                  <Input
                    type="text"
                    placeholder="Last Name"
                    value={lastName}
                    onChange={setLastName}
                    required
                    size="lg"
                    name="family-name"
                    autoComplete="family-name"
                  />
                </div>
              )}

              {/* Sign In identifier */}
              {isSignIn && (
                <Input
                  type="text"
                  placeholder="Email, User ID, or Gate Scanner Code"
                  value={identifier}
                  onChange={setIdentifier}
                  required
                  size="lg"
                  name="username"
                  id="login-identifier"
                  autoComplete="username webauthn"
                />
              )}

              {/* Sign Up fields */}
              {!isSignIn && (
                <div className="space-y-4">
                  <Input
                    type="text"
                    placeholder="User ID / Username (unique)"
                    value={userId}
                    onChange={(val) => {
                      setUserId(val);
                      setCheckingUserId(false);
                      setShowUserIdAvailable(false);
                    }}
                    required
                    size="lg"
                    name="username"
                    autoComplete="username"
                    rightElement={userIdBadge}
                    error={userIdErrorText}
                    inputClassName={`pr-28 ${
                      availability.userId === true && showUserIdAvailable
                        ? "border-emerald-500 focus:border-emerald-500"
                        : ""
                    }`}
                  />

                  <Input
                    type="email"
                    placeholder="Email Address"
                    value={email}
                    onChange={setEmail}
                    required
                    size="lg"
                    name="email"
                    autoComplete="email"
                    rightElement={emailBadge}
                    inputClassName="pr-24"
                  />
                </div>
              )}

              {/* Password */}
              <Input
                type="password"
                placeholder="Password"
                value={password}
                onChange={setPassword}
                required
                size="lg"
                name="password"
                id={isSignIn ? "login-password" : "signup-password"}
                autoComplete={isSignIn ? "current-password" : "new-password"}
              />

              {!isSignIn && (
                <>
                  <PasswordStrengthMeter
                    password={password}
                    userInputs={[userId, email, firstName, lastName]}
                  />

                  <Input
                    type="password"
                    placeholder="Confirm Password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    required
                    size="lg"
                    name="confirm-password"
                    autoComplete="new-password"
                    error={
                      confirmPassword && password !== confirmPassword
                        ? "Passwords do not match"
                        : ""
                    }
                  />
                </>
              )}

              {/* Role selection */}
              {!isSignIn && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    I want to:
                  </label>
                  <div role="radiogroup" aria-label="Account Role" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={role === "user"}
                      onClick={() => setRole("user")}
                      className={`flex items-center text-left p-3 border rounded-lg cursor-pointer transition-colors ${role === "user"
                        ? "border-purple-600 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400"
                        : "border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500"
                        }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center mr-4 shrink-0 ${role === "user" ? "bg-purple-600 text-white" : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"}`}
                      >
                        <AuthUserIcon size={20} />
                      </div>
                      <div>
                        <div className="font-medium text-gray-900 dark:text-gray-100">Attend Events</div>
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          Book and attend events
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={role === "organizer"}
                      onClick={() => setRole("organizer")}
                      className={`flex items-center text-left p-3 border rounded-lg cursor-pointer transition-colors ${role === "organizer"
                        ? "border-purple-600 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400"
                        : "border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500"
                        }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center mr-4 shrink-0 ${role === "organizer" ? "bg-purple-600 text-white" : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"}`}
                      >
                        <OrganizerIcon size={20} />
                      </div>
                      <div>
                        <div className="font-medium text-gray-900 dark:text-gray-100">Event Organizer</div>
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          Create and manage events
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {(error || oauthError || passkeyError) && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {passkeyError || oauthError || error}
                </p>
              )}

              <Button
                type="submit"
                fullWidth
                size="lg"
                loading={loading}
                loadingText="Please wait..."
                disabled={!canSubmit || passkeyLoading}
              >
                {isSignIn ? "Sign In" : "Sign Up"}
              </Button>

              {/* Alternative Sign-In Methods (Passkey & Google OAuth) */}
              {(isSignIn || showGoogleOAuth) && (
                <div className="pt-2 space-y-3">
                  <div className="relative flex items-center justify-center">
                    <div className="border-t border-gray-200 dark:border-gray-700 w-full" />
                    <span className="px-3 text-xs font-medium uppercase tracking-wider text-gray-400 dark:text-gray-500 bg-white dark:bg-gray-800 whitespace-nowrap">
                      Or continue with
                    </span>
                    <div className="border-t border-gray-200 dark:border-gray-700 w-full" />
                  </div>

                  <div className="space-y-2.5">
                    {isSignIn && (
                      <button
                        type="button"
                        disabled={loading || passkeyLoading}
                        onClick={handlePasskeySignIn}
                        className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg border border-purple-300 dark:border-purple-700 bg-purple-50/60 dark:bg-purple-950/30 text-sm font-medium text-purple-800 dark:text-purple-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition cursor-pointer disabled:opacity-50"
                      >
                        <KeyIcon size={18} />
                        <span>{passkeyLoading ? "Verifying Passkey..." : "Sign in with Passkey"}</span>
                      </button>
                    )}

                    {showGoogleOAuth && (
                      <button
                        type="button"
                        disabled={loading || passkeyLoading}
                        onClick={() => handleOAuthStart("google")}
                        className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-750 text-sm font-medium text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 transition cursor-pointer disabled:opacity-50"
                      >
                        <GoogleIcon size={18} />
                        <span>Google</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </Form>
          )}

          <div className="mt-6 text-center">
            <Link to="/" className="text-sm text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 transition">
              ← Back to Home
            </Link>
          </div>
        </div>
      </div>
      <Toast message={toast} type="info" onClose={() => setToast(null)} />
    </div>
  );
}
