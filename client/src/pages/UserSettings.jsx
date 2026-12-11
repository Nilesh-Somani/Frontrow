import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import Toast from "../ui/Toast";

// Sections (barrel import)
import {
    Sidebar,
    AccountSection,
    NotificationSection,
    BillingSection,
    SecuritySection,
} from "../sections/UserSettings";

// Utils
import { buildUserForm } from "../utils/buildUserForm";
import { validateUsername } from "../utils/usernameValidation";
import { hasPermission } from "../utils/permissions";

// Redux
import {
    getMe,
    updateSettings,
    updatePassword,
} from "../store/user/userSlice";
import { checkUserIdAvailability } from "../store/auth/authSlice";
import { setPreferences } from "../store/preferences/preferenceSlice";
import { usePageTitle } from "../hooks/usePageTitle";

const SECTION_TITLES = {
    account: "Account & Preferences",
    notifications: "Notifications",
    billing: "Billing",
    security: "Security",
};

export default function UserSettings() {
    const dispatch = useDispatch();
    const { section } = useParams();
    const navigate = useNavigate();

    const authUser = useSelector((state) => state.auth?.user);
    const loading = useSelector((state) => state.user?.loading);

    const activeTab = SECTION_TITLES[section] ? section : "account";
    const sectionName = SECTION_TITLES[activeTab] || "Settings";
    const pageTitle = section ? `${sectionName} - Settings` : "Settings";
    usePageTitle(pageTitle, { fallback: "Settings" });
    const [toast, setToast] = useState(null);

    const handleTabChange = (tabId) => {
        if (tabId === "account") {
            navigate("/settings");
        } else {
            navigate(`/settings/section/${tabId}`);
        }
    };

    /* ---------------- Fetch user once from DB ---------------- */
    useEffect(() => {
        dispatch(getMe());
    }, [dispatch]);

    /* ---------------- Build form data ---------------- */
    const builtForm = useMemo(
        () => buildUserForm(authUser),
        [authUser]
    );
    const [formOverride, setFormOverride] = useState({ base: builtForm, data: builtForm });
    const formData = formOverride.base === builtForm ? formOverride.data : builtForm;

    const setFormData = useCallback(
        (updater) => {
            setFormOverride((prev) => {
                const current = prev.base === builtForm ? prev.data : builtForm;
                const next = typeof updater === "function" ? updater(current) : updater;
                return { base: builtForm, data: next };
            });
        },
        [builtForm]
    );

    /* ---------------- Live User ID Interactive Validation & Checking ---------------- */
    const candidateUserId = formData.account?.userId;
    const [asyncUserIdCheck, setAsyncUserIdCheck] = useState({
        candidate: "",
        status: "idle",
        error: "",
    });

    const localUserIdCheck = useMemo(() => {
        if (!candidateUserId || candidateUserId === authUser?.userId) {
            return { shouldFetch: false, normalized: "", status: "idle", error: "" };
        }
        const val = validateUsername(candidateUserId);
        if (!val.isValid) {
            return { shouldFetch: false, normalized: "", status: "invalid", error: val.error };
        }
        return { shouldFetch: true, normalized: val.normalized, status: "checking", error: "" };
    }, [candidateUserId, authUser?.userId]);

    const userIdStatus = !localUserIdCheck.shouldFetch
        ? localUserIdCheck.status
        : asyncUserIdCheck.candidate === localUserIdCheck.normalized
        ? asyncUserIdCheck.status
        : "checking";

    const userIdError = !localUserIdCheck.shouldFetch
        ? localUserIdCheck.error
        : asyncUserIdCheck.candidate === localUserIdCheck.normalized
        ? asyncUserIdCheck.error
        : "";

    useEffect(() => {
        if (!localUserIdCheck.shouldFetch) return;
        const targetId = localUserIdCheck.normalized;
        const abortController = new AbortController();

        const timer = setTimeout(async () => {
            setAsyncUserIdCheck({ candidate: targetId, status: "checking", error: "" });
            try {
                const res = await dispatch(
                    checkUserIdAvailability({ userId: targetId, signal: abortController.signal })
                );
                if (abortController.signal.aborted || res.payload?.isCanceled) return;
                if (res.payload?.available === true || res.payload === true) {
                    setAsyncUserIdCheck({ candidate: targetId, status: "available", error: "" });
                } else {
                    setAsyncUserIdCheck({
                        candidate: targetId,
                        status: "taken",
                        error: res.payload?.reason || "This user ID is already taken.",
                    });
                }
            } catch {
                if (abortController.signal.aborted) return;
                setAsyncUserIdCheck({
                    candidate: targetId,
                    status: "taken",
                    error: "Failed to check user ID availability.",
                });
            }
        }, 350);

        return () => {
            clearTimeout(timer);
            abortController.abort();
        };
    }, [localUserIdCheck, dispatch]);

    if (!authUser) {
        return (
            <div className="flex-1 flex items-center justify-center py-20 text-gray-500 dark:text-gray-400">
                Loading settings...
            </div>
        );
    }

    if (section === "profile") {
        return <Navigate to="/profile" replace />;
    }

    if (section === "organization" || section === "organizer") {
        return <Navigate to="/profile/section/organizer" replace />;
    }

    if (section === "website") {
        const canManageWebsite =
            authUser?.role === "headAdmin" ||
            hasPermission(authUser, ["settings_manage", "permissions_manage"]);
        if (canManageWebsite) {
            return <Navigate to="/admin/settings" replace />;
        }
    }

    /* ---------------- Save handler ---------------- */
    const handleSave = async (sec) => {
        try {
            switch (sec) {
                case "account": {
                    const nextUserId = formData.account?.userId;
                    if (nextUserId && nextUserId !== authUser.userId) {
                        const val = validateUsername(nextUserId);
                        if (!val.isValid) {
                            setToast({ message: val.error, type: "error" });
                            return;
                        }
                    }
                    const res = await dispatch(updateSettings({
                        userId: nextUserId ? nextUserId.trim().toLowerCase() : undefined,
                        preferences: formData.account?.preferences,
                    })).unwrap();
                    if (res?.settings?.preferences) {
                        dispatch(setPreferences(res.settings.preferences));
                    }
                    break;
                }

                case "notifications":
                    await dispatch(
                        updateSettings({
                            notifications: formData.notifications,
                        })
                    ).unwrap();
                    break;

                case "billing":
                    await dispatch(updateSettings({ billing: formData.billing })).unwrap();
                    break;

                default:
                    return;
            }

            setToast({ message: `${SECTION_TITLES[sec] || "Settings"} updated successfully`, type: "success" });
            return true;
        } catch (err) {
            console.error(err);
            setToast({ message: typeof err === "string" ? err : "Failed to save changes", type: "error" });
            throw err;
        }
    };

    return (
        <div className="bg-gray-50 dark:bg-gray-900 flex-1 w-full">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Header */}
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                        Settings
                    </h1>
                    <p className="text-gray-600 dark:text-gray-400 mt-2">
                        Manage your account preferences, billing, notifications, and security settings.
                    </p>
                </div>

                <div className="flex flex-col lg:flex-row gap-8">
                    {/* Sidebar */}
                    <Sidebar
                        user={authUser}
                        activeTab={activeTab}
                        setActiveTab={handleTabChange}
                    />

                    {/* Content */}
                    <div className="flex-1" id={activeTab} data-section={activeTab}>
                        {/* ---------------- Account ---------------- */}
                        {activeTab === "account" && (
                            <AccountSection
                                userId={formData.account?.userId}
                                email={formData.account?.email}
                                role={formData.account?.role}
                                preferences={
                                    formData.account?.preferences
                                }
                                onUserIdChange={(value) =>
                                    setFormData((prev) => ({
                                        ...prev,
                                        account: {
                                            ...prev.account,
                                            userId: value,
                                        },
                                    }))
                                }
                                onPreferencesChange={(prefs) =>
                                    setFormData((prev) => ({
                                        ...prev,
                                        account: {
                                            ...prev.account,
                                            preferences: prefs,
                                        },
                                    }))
                                }
                                userIdStatus={userIdStatus}
                                userIdError={userIdError}
                                onSave={() => handleSave("account")}
                                saving={loading}
                            />
                        )}

                        {/* ---------------- Notifications ---------------- */}
                        {activeTab === "notifications" && (
                            <NotificationSection
                                notifications={
                                    formData.notifications
                                }
                                onChange={(data) =>
                                    setFormData((prev) => ({
                                        ...prev,
                                        notifications: data,
                                    }))
                                }
                                onSave={() =>
                                    handleSave("notifications")
                                }
                                saving={loading}
                            />
                        )}

                        {/* ---------------- Billing ---------------- */}
                        {activeTab === "billing" && (
                            <BillingSection
                                user={authUser}
                                billing={formData.billing}
                                onChange={(data) => setFormData((prev) => ({ ...prev, billing: data }))}
                                onSave={() => handleSave("billing")}
                                saving={loading}
                            />
                        )}

                        {/* ---------------- Security ---------------- */}
                        {activeTab === "security" && (
                            <SecuritySection
                                user={authUser}
                                onPasswordUpdate={(payload) => dispatch(updatePassword(payload)).unwrap()}
                                onMessage={(message, type = "success") => setToast({ message, type })}
                                saving={loading}
                            />
                        )}
                    </div>
                </div>
            </div>
            <Toast message={toast?.message || toast} type={toast?.type || "success"} onClose={() => setToast(null)} />
        </div>
    );
}
