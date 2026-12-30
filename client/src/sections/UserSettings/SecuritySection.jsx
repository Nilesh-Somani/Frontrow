import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { startRegistration } from "@simplewebauthn/browser";
import SaveButton from "../../ui/SaveButton";
import { Form, Input, ConfirmDialog, Modal, PasswordStrengthMeter, Tooltip } from "../../ui";
import { usePreferences } from "../../hooks/usePreferences";
import { formatDateTimeInTimezone } from "../../utils/timezone";
import {
    setup2FA,
    verify2FA,
    disable2FA,
    fetchSessions,
    revokeSession,
    revokeOtherSessions,
    fetchPasskeys,
    getPasskeyRegistrationOptions,
    registerPasskey,
    renamePasskey,
    removePasskey,
} from "../../store/user/userSlice";
import { disconnectGoogleAccount } from "../../store/auth/authSlice";
import { API_BASE_URL } from "../../api/axios";
import { getAuthToken } from "../../utils/storage";
import {
    GoogleIcon,
    KeyIcon,
    EditIcon,
    DeleteIcon,
    SmartphoneIcon,
    TabletIcon,
    SystemThemeIcon,
    CheckIcon,
} from "../../components/Icon";

const normalizedApiOrigin = API_BASE_URL.replace(/\/+$/, "").replace(/\/api$/i, "");

export default function SecuritySection({
    user = {},
    onPasswordUpdate,
    onMessage,
    saving = false,
}) {
    const dispatch = useDispatch();
    const { timezone, language, dateFormat } = usePreferences();
    const is2FAEnabled = Boolean(user.security?.twoFactorEnabled);

    // Password State
    const [passwords, setPasswords] = useState({
        current: "",
        next: "",
        confirm: "",
    });

    // 2FA Setup & Disable State
    const [setupData, setSetupData] = useState(null); // { secret, qrCodeUrl }
    const [totpCode, setTotpCode] = useState("");
    const [disablePassword, setDisablePassword] = useState("");
    const [showDisableModal, setShowDisableModal] = useState(false);
    const [twoFactorLoading, setTwoFactorLoading] = useState(false);
    const [twoFactorError, setTwoFactorError] = useState("");
    const [keyCopied, setKeyCopied] = useState(false);

    // Connected Accounts (Google) State
    const isGoogleConnected = Boolean(user?.oauth?.googleConnected || user?.oauth?.googleId);
    const [confirmDisconnectGoogle, setConfirmDisconnectGoogle] = useState(false);
    const [googleActionLoading, setGoogleActionLoading] = useState(false);

    // Sessions State
    const [sessions, setSessions] = useState([]);
    const [loadingSessions, setLoadingSessions] = useState(false);
    const [sessionToRevoke, setSessionToRevoke] = useState(null);
    const [confirmRevokeOthers, setConfirmRevokeOthers] = useState(false);
    const [sessionActionLoading, setSessionActionLoading] = useState(false);

    // Passkeys (WebAuthn) State
    const [passkeys, setPasskeys] = useState([]);
    const [loadingPasskeys, setLoadingPasskeys] = useState(false);
    const [showAddPasskeyModal, setShowAddPasskeyModal] = useState(false);
    const [newPasskeyName, setNewPasskeyName] = useState("");
    const [passkeyError, setPasskeyError] = useState("");
    const [passkeyActionLoading, setPasskeyActionLoading] = useState(false);
    const [editingPasskeyId, setEditingPasskeyId] = useState(null);
    const [editingPasskeyName, setEditingPasskeyName] = useState("");
    const [passkeyToDelete, setPasskeyToDelete] = useState(null);

    // Fetch active sessions and passkeys from DB on mount
    useEffect(() => {
        let isMounted = true;
        const loadSecurityResources = async () => {
            setLoadingSessions(true);
            setLoadingPasskeys(true);
            try {
                const [sessionsList, passkeysList] = await Promise.allSettled([
                    dispatch(fetchSessions()).unwrap(),
                    dispatch(fetchPasskeys()).unwrap(),
                ]);
                if (isMounted) {
                    if (sessionsList.status === "fulfilled") {
                        setSessions(sessionsList.value || []);
                    }
                    if (passkeysList.status === "fulfilled") {
                        setPasskeys(passkeysList.value || []);
                    }
                }
            } finally {
                if (isMounted) {
                    setLoadingSessions(false);
                    setLoadingPasskeys(false);
                }
            }
        };

        loadSecurityResources();

        return () => {
            isMounted = false;
        };
    }, [dispatch]);

    /* ================= 2FA HANDLERS ================= */
    const handleStart2FASetup = async () => {
        setTwoFactorLoading(true);
        setTwoFactorError("");
        try {
            const data = await dispatch(setup2FA()).unwrap();
            setSetupData(data);
            setTotpCode("");
        } catch (err) {
            setTwoFactorError(err || "Failed to initialize 2FA setup");
        } finally {
            setTwoFactorLoading(false);
        }
    };

    const handleVerify2FASetup = async (e) => {
        e?.preventDefault();
        if (!totpCode || totpCode.trim().length !== 6) {
            setTwoFactorError("Please enter the 6-digit verification code from your authenticator app.");
            return;
        }

        setTwoFactorLoading(true);
        setTwoFactorError("");
        try {
            await dispatch(verify2FA({ token: totpCode.trim() })).unwrap();
            setSetupData(null);
            setTotpCode("");
            onMessage?.("Two-Factor Authentication is now enabled!", "success");
        } catch (err) {
            setTwoFactorError(err || "Invalid verification code. Please try again.");
        } finally {
            setTwoFactorLoading(false);
        }
    };

    const handleDisable2FAConfirm = async (e) => {
        e?.preventDefault();
        if (!disablePassword) {
            setTwoFactorError("Password is required to disable two-factor authentication.");
            return;
        }

        setTwoFactorLoading(true);
        setTwoFactorError("");
        try {
            await dispatch(disable2FA({ password: disablePassword })).unwrap();
            setShowDisableModal(false);
            setDisablePassword("");
            onMessage?.("Two-Factor Authentication has been disabled.", "success");
        } catch (err) {
            setTwoFactorError(err || "Failed to disable 2FA. Verify your password.");
        } finally {
            setTwoFactorLoading(false);
        }
    };

    /* ================= PASSKEY HANDLERS ================= */
    const handleAddPasskeySubmit = async (e) => {
        e?.preventDefault();
        setPasskeyError("");
        if (typeof window === "undefined" || !window.PublicKeyCredential) {
            setPasskeyError("Passkeys are not supported on this device or browser.");
            return;
        }

        setPasskeyActionLoading(true);
        try {
            const options = await dispatch(getPasskeyRegistrationOptions()).unwrap();
            const credential = await startRegistration({ optionsJSON: options });
            const created = await dispatch(
                registerPasskey({
                    credential,
                    passkeyName: newPasskeyName.trim() || undefined,
                })
            ).unwrap();
            if (created) {
                setPasskeys((prev) => [...prev, created]);
            } else {
                const refreshed = await dispatch(fetchPasskeys()).unwrap();
                setPasskeys(refreshed || []);
            }
            setShowAddPasskeyModal(false);
            setNewPasskeyName("");
            onMessage?.("Passkey registered successfully!", "success");
        } catch (err) {
            if (err?.name === "NotAllowedError" || err?.name === "AbortError") {
                setPasskeyError("Passkey setup was cancelled or timed out.");
            } else {
                setPasskeyError(
                    typeof err === "string" ? err : err?.message || "Failed to register passkey."
                );
            }
        } finally {
            setPasskeyActionLoading(false);
        }
    };

    const handleRenamePasskeySubmit = async (e, id) => {
        e?.preventDefault();
        const trimmed = editingPasskeyName.trim();
        if (!trimmed) {
            onMessage?.("Passkey name cannot be empty.", "error");
            return;
        }

        setPasskeyActionLoading(true);
        try {
            const updated = await dispatch(renamePasskey({ id, name: trimmed })).unwrap();
            setPasskeys((prev) =>
                prev.map((pk) => (pk._id === id ? { ...pk, name: updated?.name || trimmed } : pk))
            );
            setEditingPasskeyId(null);
            setEditingPasskeyName("");
            onMessage?.("Passkey renamed successfully.", "success");
        } catch (err) {
            onMessage?.(typeof err === "string" ? err : "Failed to rename passkey.", "error");
        } finally {
            setPasskeyActionLoading(false);
        }
    };

    const handleDeletePasskeyConfirm = async () => {
        if (!passkeyToDelete) return;
        setPasskeyActionLoading(true);
        try {
            await dispatch(removePasskey(passkeyToDelete._id)).unwrap();
            setPasskeys((prev) => prev.filter((pk) => pk._id !== passkeyToDelete._id));
            setPasskeyToDelete(null);
            onMessage?.("Passkey removed successfully.", "success");
        } catch (err) {
            onMessage?.(typeof err === "string" ? err : "Failed to remove passkey.", "error");
        } finally {
            setPasskeyActionLoading(false);
        }
    };

    /* ================= CONNECTED ACCOUNTS HANDLERS ================= */
    const handleConnectGoogle = () => {
        const token = getAuthToken();
        if (!token) {
            onMessage?.("Your session expired. Please sign in again to connect Google.", "error");
            return;
        }
        window.location.href = `${normalizedApiOrigin}/api/auth/oauth/google?mode=connect&token=${encodeURIComponent(token)}`;
    };

    const handleDisconnectGoogle = async () => {
        setGoogleActionLoading(true);
        try {
            await dispatch(disconnectGoogleAccount()).unwrap();
            setConfirmDisconnectGoogle(false);
            onMessage?.("Google account has been disconnected.", "success");
        } catch (err) {
            onMessage?.(typeof err === "string" ? err : "Failed to disconnect Google account", "error");
        } finally {
            setGoogleActionLoading(false);
        }
    };

    /* ================= SESSIONS HANDLERS ================= */
    const handleRevokeSingle = async () => {
        if (!sessionToRevoke) return;
        setSessionActionLoading(true);
        try {
            await dispatch(revokeSession(sessionToRevoke.sessionId)).unwrap();
            setSessions((prev) => prev.filter((s) => s.sessionId !== sessionToRevoke.sessionId));
            onMessage?.("Session has been revoked.", "success");
            setSessionToRevoke(null);
        } catch (err) {
            onMessage?.(err || "Failed to revoke session", "error");
        } finally {
            setSessionActionLoading(false);
        }
    };

    const handleRevokeOthers = async () => {
        setSessionActionLoading(true);
        try {
            await dispatch(revokeOtherSessions()).unwrap();
            setSessions((prev) => prev.filter((s) => s.isCurrent));
            onMessage?.("All other sessions have been logged out.", "success");
            setConfirmRevokeOthers(false);
        } catch (err) {
            onMessage?.(err || "Failed to revoke other sessions", "error");
        } finally {
            setSessionActionLoading(false);
        }
    };

    const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

    return (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 sm:p-8 space-y-10 shadow-xs">
            {/* Header */}
            <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                    Security &amp; Authentication
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    Keep your account secure by updating passwords, managing two-factor authentication, and monitoring active devices.
                </p>
            </div>

            {/* ================= 1. Change Password ================= */}
            <div className="space-y-6">
                <div>
                    <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                        Change Password
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Ensure your account is using a strong, unique password with at least 8 characters.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                    <Input
                        label="Current Password"
                        type="password"
                        value={passwords.current}
                        onChange={(val) => setPasswords((prev) => ({ ...prev, current: val }))}
                        name="current-password"
                        autoComplete="current-password"
                    />

                    <div>
                        <Input
                            label="New Password"
                            type="password"
                            value={passwords.next}
                            onChange={(val) => setPasswords((prev) => ({ ...prev, next: val }))}
                            name="new-password"
                            autoComplete="new-password"
                        />
                        <PasswordStrengthMeter
                            password={passwords.next}
                            userInputs={[user?.userId, user?.email, user?.profile?.firstName, user?.profile?.lastName]}
                        />
                    </div>

                    <Input
                        label="Confirm New Password"
                        type="password"
                        value={passwords.confirm}
                        onChange={(val) => setPasswords((prev) => ({ ...prev, confirm: val }))}
                        name="confirm-new-password"
                        autoComplete="new-password"
                    />
                </div>

                <div className="flex justify-end pt-2">
                    <SaveButton
                        loading={saving}
                        onClick={async () => {
                            if (!passwords.current) {
                                onMessage?.("Please enter your current password", "error");
                                return;
                            }
                            if (!passwords.next || passwords.next.length < 8) {
                                onMessage?.("New password must be at least 8 characters long", "error");
                                return;
                            }
                            if (passwords.next !== passwords.confirm) {
                                onMessage?.("New passwords do not match", "error");
                                return;
                            }
                            try {
                                await onPasswordUpdate?.({
                                    currentPassword: passwords.current,
                                    newPassword: passwords.next,
                                });
                                setPasswords({ current: "", next: "", confirm: "" });
                                onMessage?.("Password updated successfully", "success");
                            } catch (error) {
                                onMessage?.(error || "Password update failed", "error");
                            }
                        }}
                    >
                        Update Password
                    </SaveButton>
                </div>
            </div>

            {/* ================= 2. Two-Factor Authentication ================= */}
            <div className="border-t border-gray-100 dark:border-gray-700 pt-8 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                Two-Factor Authentication (2FA)
                            </h3>
                            {is2FAEnabled && (
                                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300 rounded-full border border-green-200 dark:border-green-800">
                                    Enabled
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
                            Protect your account by requiring an authenticator code (Google Authenticator, Authy, etc.) during sign-in.
                        </p>
                    </div>

                    {!is2FAEnabled ? (
                        <button
                            type="button"
                            onClick={handleStart2FASetup}
                            disabled={twoFactorLoading}
                            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium transition cursor-pointer shadow-xs disabled:opacity-60 self-start sm:self-auto"
                        >
                            {twoFactorLoading ? "Setting up..." : "Enable 2FA"}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                setTwoFactorError("");
                                setDisablePassword("");
                                setShowDisableModal(true);
                            }}
                            className="px-4 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition cursor-pointer self-start sm:self-auto"
                        >
                            Disable 2FA
                        </button>
                    )}
                </div>
            </div>

            {/* ================= 3. Passkeys (WebAuthn) ================= */}
            <div className="border-t border-gray-100 dark:border-gray-700 pt-8 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                                Passkeys (Biometric &amp; Device Sign-In)
                            </h3>
                            {passkeys.length > 0 && (
                                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-300 rounded-full border border-purple-200 dark:border-purple-800">
                                    {passkeys.length} Active
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
                            Use Touch ID, Face ID, Windows Hello, or a hardware security key for passwordless, phishing-resistant sign-in.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setPasskeyError("");
                            setNewPasskeyName("");
                            setShowAddPasskeyModal(true);
                        }}
                        disabled={passkeyActionLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition cursor-pointer shadow-xs disabled:opacity-60 self-start sm:self-auto"
                    >
                        <KeyIcon size={15} />
                        <span>Add Passkey</span>
                    </button>
                </div>

                {loadingPasskeys ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400 py-4 text-center">Loading registered passkeys...</p>
                ) : passkeys.length > 0 ? (
                    <div className="space-y-3">
                        {passkeys.map((pk) => {
                            const isEditing = editingPasskeyId === pk._id;
                            return (
                                <div
                                    key={pk._id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-750/50"
                                >
                                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 flex items-center justify-center shrink-0 text-purple-600 dark:text-purple-400 shadow-2xs">
                                            <KeyIcon size={18} />
                                        </div>

                                        <div className="min-w-0 flex-1 space-y-0.5">
                                            {isEditing ? (
                                                <form
                                                    noValidate
                                                    onSubmit={(e) => handleRenamePasskeySubmit(e, pk._id)}
                                                    className="flex flex-wrap items-center gap-2"
                                                >
                                                    <Input
                                                        size="sm"
                                                        value={editingPasskeyName}
                                                        onChange={(val) => setEditingPasskeyName(val)}
                                                        maxLength={64}
                                                        aria-label="Passkey name"
                                                        autoFocus
                                                        className="w-48 sm:w-56"
                                                    />
                                                    <button
                                                        type="submit"
                                                        disabled={passkeyActionLoading || !editingPasskeyName.trim()}
                                                        className="px-2.5 py-1 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition cursor-pointer disabled:opacity-50"
                                                    >
                                                        Save
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={passkeyActionLoading}
                                                        onClick={() => {
                                                            setEditingPasskeyId(null);
                                                            setEditingPasskeyName("");
                                                        }}
                                                        className="px-2.5 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-700 rounded-lg transition cursor-pointer"
                                                    >
                                                        Cancel
                                                    </button>
                                                </form>
                                            ) : (
                                                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                    {pk.name || "Passkey"}
                                                </p>
                                            )}

                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
                                                {pk.createdAt && (
                                                    <span>Added: {formatDateTimeInTimezone(pk.createdAt, timezone, { dateFormat }, language)}</span>
                                                )}
                                                <span>
                                                    • Last used:{" "}
                                                    {pk.lastUsedAt
                                                        ? formatDateTimeInTimezone(pk.lastUsedAt, timezone, { dateFormat }, language)
                                                        : "Never"}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {!isEditing && (
                                        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingPasskeyId(pk._id);
                                                    setEditingPasskeyName(pk.name || "");
                                                }}
                                                disabled={passkeyActionLoading}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition cursor-pointer disabled:opacity-50"
                                            >
                                                <EditIcon size={14} />
                                                <span>Rename</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setPasskeyToDelete(pk)}
                                                disabled={passkeyActionLoading}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition cursor-pointer disabled:opacity-50"
                                            >
                                                <DeleteIcon size={14} />
                                                <span>Remove</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="p-5 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl text-center text-xs sm:text-sm text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-750/30">
                        No passkeys registered yet. Add a passkey for faster, biometric sign-in.
                    </div>
                )}
            </div>

            {/* ================= 4. Connected Accounts ================= */}
            <div className="border-t border-gray-100 dark:border-gray-700 pt-8 space-y-4">
                <div>
                    <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                        Connected Accounts
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Link your Google account for faster, one-click sign-in without extra email OTP verification.
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-750/50">
                    <div className="flex items-start sm:items-center gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 flex items-center justify-center shrink-0 shadow-2xs">
                            <GoogleIcon size={20} />
                        </div>
                        <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                    Google
                                </span>
                                {isGoogleConnected ? (
                                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300 rounded-full border border-green-200 dark:border-green-800">
                                        Connected
                                    </span>
                                ) : (
                                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-full border border-gray-200 dark:border-gray-600">
                                        Not Connected
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                {isGoogleConnected
                                    ? user.oauth?.googleEmail || "Linked with Google Sign-In"
                                    : "Pre-link your Google account so you can sign in seamlessly."}
                            </p>
                        </div>
                    </div>

                    {isGoogleConnected ? (
                        <button
                            type="button"
                            onClick={() => setConfirmDisconnectGoogle(true)}
                            disabled={googleActionLoading}
                            className="px-4 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition cursor-pointer disabled:opacity-60 self-start sm:self-auto"
                        >
                            Disconnect Google
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={handleConnectGoogle}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-100 border border-gray-300 dark:border-gray-600 rounded-lg text-xs font-semibold transition cursor-pointer shadow-2xs self-start sm:self-auto"
                        >
                            <GoogleIcon size={15} />
                            <span>Connect Google Account</span>
                        </button>
                    )}
                </div>
            </div>

            {/* ================= 5. Active Sessions ================= */}
            <div className="border-t border-gray-100 dark:border-gray-700 pt-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                            Active Devices &amp; Sessions
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            Devices currently authenticated with your account.
                        </p>
                    </div>

                    {otherSessionsCount > 0 && (
                        <button
                            type="button"
                            onClick={() => setConfirmRevokeOthers(true)}
                            className="px-3.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition cursor-pointer self-start sm:self-auto"
                        >
                            Revoke All Other Sessions ({otherSessionsCount})
                        </button>
                    )}
                </div>

                {loadingSessions ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400 py-4 text-center">Loading active sessions...</p>
                ) : sessions.length > 0 ? (
                    <div className="space-y-3">
                        {sessions.map((s) => (
                            <div
                                key={s.sessionId || s.ip}
                                className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-gray-50/70 dark:bg-gray-750/50 border border-gray-200 dark:border-gray-700 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-750 transition gap-4"
                            >
                                <div className="flex items-start sm:items-center gap-3">
                                    <div className="w-10 h-10 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 flex items-center justify-center text-gray-600 dark:text-gray-200 shadow-2xs shrink-0">
                                        {s.device === "Mobile" ? (
                                            <SmartphoneIcon size={18} />
                                        ) : s.device === "Tablet" ? (
                                            <TabletIcon size={18} />
                                        ) : (
                                            <SystemThemeIcon size={18} />
                                        )}
                                    </div>

                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                {s.browser || "Web Browser"} on {s.os || s.device || "Computer"}
                                            </p>
                                            {s.isCurrent && (
                                                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300 rounded-full border border-green-200 dark:border-green-800">
                                                    Current Device
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
                                            <span>IP: {s.ip}</span>
                                            {s.createdAt && (
                                                <span>• Signed in: {formatDateTimeInTimezone(s.createdAt, timezone, { dateFormat }, language)}</span>
                                            )}
                                            <span>• Last active: {s.lastActive ? formatDateTimeInTimezone(s.lastActive, timezone, { dateFormat }, language) : "Just now"}</span>
                                            {s.expiresAt && (
                                                <span>• Expires: {formatDateTimeInTimezone(s.expiresAt, timezone, { dateFormat }, language)}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {!s.isCurrent && (
                                    <button
                                        type="button"
                                        onClick={() => setSessionToRevoke(s)}
                                        className="text-xs text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 font-medium px-3 py-1.5 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition cursor-pointer self-end sm:self-auto border border-red-200 dark:border-red-800 sm:border-transparent sm:dark:border-transparent"
                                    >
                                        Revoke
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-6 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl text-center text-sm text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-750/30">
                        Current session active.
                    </div>
                )}
            </div>

            {/* Modal: 2FA TOTP Setup */}
            <Modal
                isOpen={Boolean(setupData)}
                onClose={() => {
                    if (!twoFactorLoading) {
                        setSetupData(null);
                        setTotpCode("");
                        setTwoFactorError("");
                    }
                }}
                title="Set Up Two-Factor Authentication"
                subtitle="Scan the QR code with your authenticator app to enable 2FA."
                maxWidth="max-w-md"
                loading={twoFactorLoading}
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full">
                        <button
                            type="button"
                            onClick={() => {
                                setSetupData(null);
                                setTotpCode("");
                                setTwoFactorError("");
                            }}
                            disabled={twoFactorLoading}
                            className="px-4 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition cursor-pointer disabled:opacity-50 text-center"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="two-factor-setup-form"
                            disabled={twoFactorLoading || totpCode.length !== 6}
                            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
                        >
                            {twoFactorLoading ? (
                                <>
                                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                    </svg>
                                    Verifying...
                                </>
                            ) : (
                                "Verify & Activate"
                            )}
                        </button>
                    </div>
                }
            >
                {setupData && (
                    <Form id="two-factor-setup-form" onSubmit={handleVerify2FASetup} className="space-y-4">
                        {/* Step 1: Instructions */}
                        <div className="p-3 bg-purple-50/70 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-800 rounded-xl text-xs text-purple-900 dark:text-purple-200 leading-relaxed flex items-start gap-2.5">
                            <SmartphoneIcon size={16} className="shrink-0 text-purple-600 dark:text-purple-400 mt-0.5" />
                            <div>
                                <p className="font-semibold text-purple-950 dark:text-purple-100">Step 1: Scan QR Code</p>
                                <p className="text-purple-800 dark:text-purple-300 mt-0.5">
                                    Open Google Authenticator, Authy, or your preferred authenticator app and scan this code.
                                </p>
                            </div>
                        </div>

                        {/* Step 2: Responsive QR Code */}
                        <div className="flex flex-col items-center justify-center p-3 sm:p-4 bg-gray-50/80 dark:bg-gray-900/60 rounded-xl border border-gray-200 dark:border-gray-700">
                            <img
                                src={setupData.qrCodeUrl}
                                alt="2FA QR Code"
                                className="w-36 h-36 sm:w-44 sm:h-44 max-w-full aspect-square rounded-lg shadow-2xs bg-white p-1.5 object-contain"
                            />
                        </div>

                        {/* Step 3: Manual Secret Key */}
                        <div className="p-3 bg-gray-50 dark:bg-gray-750/50 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
                            <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 block mb-1.5">
                                Can't scan? Enter this manual secret key:
                            </span>
                            <div className="flex items-center justify-center gap-2">
                                <code className="text-xs sm:text-sm font-mono font-bold text-purple-700 dark:text-purple-300 tracking-wider break-all select-all">
                                    {setupData.secret}
                                </code>
                                <Tooltip content={keyCopied ? "Copied!" : "Copy Secret Key"} variant="settings" placement="top">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (navigator?.clipboard?.writeText) {
                                                navigator.clipboard.writeText(setupData.secret);
                                                setKeyCopied(true);
                                                setTimeout(() => setKeyCopied(false), 2000);
                                            }
                                        }}
                                        className="inline-flex items-center gap-1 p-1 px-2 text-[11px] font-medium text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 hover:bg-purple-100/60 dark:hover:bg-purple-900/40 rounded transition cursor-pointer shrink-0 border border-purple-200 dark:border-purple-800"
                                        aria-label="Copy Secret Key"
                                    >
                                        {keyCopied ? (
                                            <>
                                                <CheckIcon size={12} />
                                                <span>Copied</span>
                                            </>
                                        ) : (
                                            "Copy"
                                        )}
                                    </button>
                                </Tooltip>
                            </div>
                        </div>

                        {/* Step 4: Verification Code Input */}
                        <Input
                            label="Step 2: Enter 6-Digit Authenticator Code"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            value={totpCode}
                            maxLength={6}
                            placeholder="123456"
                            onChange={(val) => {
                                setTotpCode(val.replace(/\D/g, ""));
                                setTwoFactorError("");
                            }}
                            inputClassName="text-center font-mono text-lg tracking-widest"
                            required
                            autoFocus
                        />

                        {/* Error Message */}
                        {twoFactorError && (
                            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-medium flex items-center gap-2">
                                <svg className="w-4 h-4 shrink-0 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                </svg>
                                <span>{twoFactorError}</span>
                            </div>
                        )}
                    </Form>
                )}
            </Modal>

            {/* Modal: Disable 2FA with Password Confirmation */}
            <Modal
                isOpen={showDisableModal}
                onClose={() => {
                    if (!twoFactorLoading) {
                        setShowDisableModal(false);
                        setDisablePassword("");
                        setTwoFactorError("");
                    }
                }}
                title="Disable Two-Factor Auth?"
                subtitle="Disabling 2FA reduces the security of your account."
                maxWidth="max-w-md"
                loading={twoFactorLoading}
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full">
                        <button
                            type="button"
                            onClick={() => {
                                setShowDisableModal(false);
                                setDisablePassword("");
                                setTwoFactorError("");
                            }}
                            disabled={twoFactorLoading}
                            className="px-4 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition cursor-pointer disabled:opacity-50 text-center"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="disable-2fa-form"
                            disabled={twoFactorLoading || !disablePassword}
                            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
                        >
                            {twoFactorLoading ? "Disabling..." : "Disable 2FA"}
                        </button>
                    </div>
                }
            >
                <Form id="disable-2fa-form" onSubmit={handleDisable2FAConfirm} className="space-y-4">
                    <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                        Please confirm your current account password to disable two-factor authentication.
                    </p>

                    {twoFactorError && (
                        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-medium">
                            {twoFactorError}
                        </div>
                    )}

                    <Input
                        label="Current Account Password"
                        type="password"
                        value={disablePassword}
                        onChange={(val) => {
                            setDisablePassword(val);
                            setTwoFactorError("");
                        }}
                        placeholder="Enter your password"
                        required
                        autoFocus
                    />
                </Form>
            </Modal>

            {/* Modal: Add Passkey */}
            <Modal
                isOpen={showAddPasskeyModal}
                onClose={() => {
                    if (!passkeyActionLoading) {
                        setShowAddPasskeyModal(false);
                        setNewPasskeyName("");
                        setPasskeyError("");
                    }
                }}
                title="Register a New Passkey"
                subtitle="Give this passkey a recognizable name, then confirm with your device biometric or security key."
                maxWidth="max-w-md"
                loading={passkeyActionLoading}
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full">
                        <button
                            type="button"
                            onClick={() => {
                                setShowAddPasskeyModal(false);
                                setNewPasskeyName("");
                                setPasskeyError("");
                            }}
                            disabled={passkeyActionLoading}
                            className="px-4 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition cursor-pointer disabled:opacity-50 text-center"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="add-passkey-form"
                            disabled={passkeyActionLoading}
                            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition cursor-pointer shadow-xs disabled:opacity-50"
                        >
                            {passkeyActionLoading ? "Waiting for device..." : "Continue & Register"}
                        </button>
                    </div>
                }
            >
                <Form id="add-passkey-form" onSubmit={handleAddPasskeySubmit} className="space-y-4">
                    <Input
                        label="Passkey Name (optional)"
                        type="text"
                        maxLength={64}
                        value={newPasskeyName}
                        onChange={(val) => {
                            setNewPasskeyName(val);
                            if (passkeyError) setPasskeyError("");
                        }}
                        placeholder="e.g., MacBook Touch ID, Windows Hello"
                        autoFocus
                    />

                    {passkeyError && (
                        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-medium">
                            {passkeyError}
                        </div>
                    )}
                </Form>
            </Modal>

            {/* Confirm Remove Passkey */}
            <ConfirmDialog
                isOpen={Boolean(passkeyToDelete)}
                onClose={() => !passkeyActionLoading && setPasskeyToDelete(null)}
                onConfirm={handleDeletePasskeyConfirm}
                title="Remove Passkey?"
                variant="danger"
                confirmText="Remove Passkey"
                cancelText="Cancel"
                loading={passkeyActionLoading}
            >
                {passkeyToDelete && (
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                        Are you sure you want to remove the passkey{" "}
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                            {passkeyToDelete.name || "Passkey"}
                        </span>
                        ? You will no longer be able to use it to sign in to your account.
                    </p>
                )}
            </ConfirmDialog>

            {/* Confirm Disconnect Google Account */}
            <ConfirmDialog
                isOpen={confirmDisconnectGoogle}
                onClose={() => !googleActionLoading && setConfirmDisconnectGoogle(false)}
                onConfirm={handleDisconnectGoogle}
                title="Disconnect Google Account?"
                variant="danger"
                confirmText="Disconnect Google"
                cancelText="Cancel"
                loading={googleActionLoading}
            >
                <p className="text-sm text-gray-600 dark:text-gray-300">
                    Are you sure you want to disconnect{" "}
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {user?.oauth?.googleEmail || "your Google account"}
                    </span>
                    ? You can still sign in with your password, and future Google Sign-In attempts will require email OTP verification.
                </p>
            </ConfirmDialog>

            {/* Confirm Revoke Single Session */}
            <ConfirmDialog
                isOpen={!!sessionToRevoke}
                onClose={() => setSessionToRevoke(null)}
                onConfirm={handleRevokeSingle}
                title="Revoke Session?"
                variant="danger"
                confirmText="Revoke Session"
                cancelText="Cancel"
                loading={sessionActionLoading}
            >
                {sessionToRevoke && (
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                        Are you sure you want to log out the active session on{" "}
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                            {sessionToRevoke.browser} ({sessionToRevoke.os || sessionToRevoke.device})
                        </span>{" "}
                        at IP {sessionToRevoke.ip}? That device will be required to sign in again.
                    </p>
                )}
            </ConfirmDialog>

            {/* Confirm Revoke All Other Sessions */}
            <ConfirmDialog
                isOpen={confirmRevokeOthers}
                onClose={() => setConfirmRevokeOthers(false)}
                onConfirm={handleRevokeOthers}
                title="Revoke All Other Sessions?"
                variant="danger"
                confirmText="Revoke All Others"
                cancelText="Cancel"
                loading={sessionActionLoading}
            >
                <p className="text-sm text-gray-600 dark:text-gray-300">
                    Are you sure you want to log out all other devices? Only your current device will remain logged in.
                </p>
            </ConfirmDialog>
        </div>
    );
}