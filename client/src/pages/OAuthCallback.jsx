import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import {
    exchangeOAuthCode,
    verifyGoogleConnectOtp,
    resendGoogleConnectOtp,
} from "../store/auth/authSlice";
import { getMe } from "../store/user/userSlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { parseOAuthCallbackUrl } from "../utils/routeUtils";
import { Button, Form, Input } from "../ui";
import { ConfirmedIcon, GoogleIcon } from "../components/Icon";

function navigatePostLogin(navigate, user) {
    if (user?.isScannerAccount || user?.role === "scanner") {
        navigate("/verify-ticket", { replace: true });
    } else if (user?.role === "admin" || user?.role === "headAdmin") {
        navigate("/dashboard", { replace: true });
    } else if (user?.role === "organizer") {
        if (user?.organizerProfile?.status === "approved") {
            navigate("/dashboard", { replace: true });
        } else {
            navigate("/organizer-application", { replace: true });
        }
    } else {
        navigate("/", { replace: true });
    }
}

/**
 * Handles the browser redirect target from OAuth provider callbacks (`/auth/oauth/callback/...`),
 * exchanging short-lived codes, confirming account-link callbacks, or verifying Google OTP challenges.
 */
export default function OAuthCallback() {
    const location = useLocation();
    const navigate = useNavigate();
    const dispatch = useDispatch();

    const {
        provider,
        code,
        challengeToken,
        connected,
        errorMessage: parsedError,
    } = useMemo(
        () => parseOAuthCallbackUrl(location.pathname, location.search),
        [location.pathname, location.search]
    );

    usePageTitle(
        challengeToken
            ? "Verify Email to Connect Google"
            : connected
            ? "Google Account Connected"
            : "Completing Sign In"
    );

    const [asyncError, setAsyncError] = useState("");
    const [otp, setOtp] = useState("");
    const [verifying, setVerifying] = useState(false);
    const [resending, setResending] = useState(false);
    const [challengeError, setChallengeError] = useState("");
    const [resendFeedback, setResendFeedback] = useState("");

    const errorMessage =
        parsedError ||
        asyncError ||
        (!connected && !challengeToken && !code ? "Missing authorization exchange code." : "");

    useEffect(() => {
        if (parsedError) {
            return;
        }

        // 1. Pre-link / Connect flow completed from Security Settings
        if (connected) {
            let active = true;
            let redirectTimer = null;

            dispatch(getMe())
                .catch(() => {})
                .finally(() => {
                    if (!active) return;
                    redirectTimer = setTimeout(() => {
                        if (active) {
                            navigate("/settings/section/security", { replace: true });
                        }
                    }, 1200);
                });

            return () => {
                active = false;
                if (redirectTimer) clearTimeout(redirectTimer);
            };
        }

        // 2. Email OTP Verification Challenge for unlinked Google Sign-In
        if (challengeToken || !code) {
            return;
        }

        // 3. Standard OAuth authorization code exchange
        let active = true;
        dispatch(exchangeOAuthCode({ code }))
            .unwrap()
            .then((data) => {
                if (!active) return;
                navigatePostLogin(navigate, data?.user);
            })
            .catch((err) => {
                if (!active) return;
                setAsyncError(typeof err === "string" ? err : "OAuth sign-in failed.");
            });

        return () => {
            active = false;
        };
    }, [code, challengeToken, connected, parsedError, dispatch, navigate]);

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        const cleanedOtp = otp.replace(/\D/g, "");
        if (cleanedOtp.length !== 6) {
            setChallengeError("Please enter the 6-digit verification code sent to your email.");
            return;
        }

        setVerifying(true);
        setChallengeError("");
        setResendFeedback("");
        try {
            const data = await dispatch(
                verifyGoogleConnectOtp({ challengeToken, otp: cleanedOtp })
            ).unwrap();
            navigatePostLogin(navigate, data?.user || data);
        } catch (err) {
            setChallengeError(
                typeof err === "string" ? err : "Verification failed. Check the code and try again."
            );
        } finally {
            setVerifying(false);
        }
    };

    const handleResendOtp = async () => {
        setResending(true);
        setChallengeError("");
        setResendFeedback("");
        try {
            const res = await dispatch(resendGoogleConnectOtp({ challengeToken })).unwrap();
            setResendFeedback(
                res?.message || "A fresh 6-digit verification code has been sent to your email."
            );
        } catch (err) {
            setChallengeError(
                typeof err === "string" ? err : "Could not resend verification code. Please try again."
            );
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="flex-1 flex items-center justify-center px-4 py-12">
            {errorMessage ? (
                <div className="max-w-md w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-8 shadow-sm text-center space-y-4">
                    <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                        Social Sign-In Failed
                    </h1>
                    <p className="text-sm text-red-600 dark:text-red-400">
                        {errorMessage}
                    </p>
                    <div className="pt-2">
                        <Link to="/auth/signin">
                            <Button fullWidth>Back to Sign In</Button>
                        </Link>
                    </div>
                </div>
            ) : connected ? (
                <div className="max-w-md w-full rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-gray-800 p-8 shadow-sm text-center space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                        <ConfirmedIcon size={26} />
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <GoogleIcon size={14} />
                        <span>Google Linked</span>
                    </div>
                    <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                        Google Account Connected
                    </h1>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                        Your Google account has been verified and linked. Redirecting you to Security Settings…
                    </p>
                    <div className="pt-2">
                        <Link to="/settings/section/security">
                            <Button fullWidth>Continue to Security Settings</Button>
                        </Link>
                    </div>
                </div>
            ) : challengeToken ? (
                <div className="max-w-md w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-6 sm:p-8 shadow-md space-y-5">
                    <div className="text-center space-y-2">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 flex items-center justify-center">
                            <GoogleIcon size={24} />
                        </div>
                        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                            Verify Email to Connect Google Account
                        </h1>
                        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                            Your Google account wasn&apos;t previously connected to this Frontrow account. To protect your account, we emailed a 6-digit verification code to confirm ownership and link Google.
                        </p>
                    </div>

                    <Form onSubmit={handleVerifyOtp} className="space-y-4">
                        <Input
                            label="6-Digit Verification Code"
                            name="googleConnectOtp"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            placeholder="123456"
                            value={otp}
                            onChange={(val) => {
                                setOtp(val.replace(/\D/g, ""));
                                if (challengeError) setChallengeError("");
                            }}
                            size="lg"
                            inputClassName="text-center font-mono text-xl tracking-widest"
                            autoFocus
                            required
                        />

                        {challengeError && (
                            <div className="p-3 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300">
                                {challengeError}
                            </div>
                        )}

                        {resendFeedback && (
                            <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                {resendFeedback}
                            </div>
                        )}

                        <Button
                            type="submit"
                            fullWidth
                            size="lg"
                            loading={verifying}
                            loadingText="Verifying & Connecting..."
                            disabled={verifying || resending || otp.length !== 6}
                        >
                            Verify &amp; Connect Google
                        </Button>
                    </Form>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
                        <button
                            type="button"
                            onClick={handleResendOtp}
                            disabled={verifying || resending}
                            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 transition cursor-pointer disabled:opacity-50"
                        >
                            {resending ? "Sending new code..." : "Resend Code"}
                        </button>
                        <Link
                            to="/auth/signin"
                            className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition"
                        >
                            &larr; Back to Sign In
                        </Link>
                    </div>
                </div>
            ) : (
                <div className="max-w-md w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-8 shadow-sm text-center space-y-4">
                    <div className="w-10 h-10 mx-auto rounded-full border-4 border-purple-200 border-t-purple-600 animate-spin" />
                    <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                        Completing {provider ? `${provider.charAt(0).toUpperCase()}${provider.slice(1)} ` : ""}Sign-In…
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Securing your session and loading your account permissions.
                    </p>
                </div>
            )}
        </div>
    );
}
