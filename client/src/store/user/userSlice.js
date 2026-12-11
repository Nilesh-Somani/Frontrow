import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { setAuthUser } from "../auth/authSlice";
import { getAuthUser } from "../../utils/storage";
import axios from "../../api/axios";

/* =========================================================
   GET CURRENT USER (ME)
========================================================= */
export const getMe = createAsyncThunk(
    "user/getMe",
    async (_, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.get("/users/me");
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch user"
            );
        }
    }
);

/* =========================================================
   UPDATE BASIC PROFILE
========================================================= */
export const updateProfile = createAsyncThunk(
    "user/updateProfile",
    async (payload, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.put("/users/profile", payload);
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Profile update failed"
            );
        }
    }
);

/* =========================================================
   UPDATE ORGANIZER PROFILE
========================================================= */
export const updateOrganizerProfile = createAsyncThunk(
    "user/updateOrganizerProfile",
    async (payload, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.put("/users/organizer", payload);
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Organizer profile update failed"
            );
        }
    }
);

/* =========================================================
   UPDATE SETTINGS
========================================================= */
export const updateSettings = createAsyncThunk(
    "user/updateSettings",
    async (payload, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.put("/users/settings", payload);
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Settings update failed"
            );
        }
    }
);

export const updateBilling = createAsyncThunk(
    "user/updateBilling",
    async (payload, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.put("/users/billing", payload);
            const billingData = res.data?.data?.billing || res.data?.data || res.data;
            dispatch(getMe());
            return billingData;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Billing update failed"
            );
        }
    }
);

export const updatePassword = createAsyncThunk(
    "user/updatePassword",
    async (payload, { rejectWithValue }) => {
        try {
            const res = await axios.put("/users/password", payload);
            return res.data?.data || res.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Password update failed");
        }
    }
);

export const updateTwoFactor = createAsyncThunk(
    "user/updateTwoFactor",
    async (enabled, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.put("/users/security/2fa", { enabled });
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Two-factor authentication update failed");
        }
    }
);

/* =========================================================
   REAL 2FA TOTP (Section 17)
========================================================= */
export const setup2FA = createAsyncThunk(
    "user/setup2FA",
    async (_, { rejectWithValue }) => {
        try {
            const res = await axios.post("/users/security/2fa/setup");
            return res.data?.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to initiate 2FA setup");
        }
    }
);

export const verify2FA = createAsyncThunk(
    "user/verify2FA",
    async ({ token }, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.post("/users/security/2fa/verify", { token });
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Invalid 2FA code");
        }
    }
);

export const disable2FA = createAsyncThunk(
    "user/disable2FA",
    async ({ password }, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.post("/users/security/2fa/disable", { password });
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to disable 2FA. Verify your password.");
        }
    }
);

/* =========================================================
   ACTIVE SESSIONS (Section 18)
========================================================= */
export const fetchSessions = createAsyncThunk(
    "user/fetchSessions",
    async (_, { rejectWithValue }) => {
        try {
            const res = await axios.get("/users/sessions");
            return res.data?.data?.sessions || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch sessions");
        }
    }
);

export const revokeSession = createAsyncThunk(
    "user/revokeSession",
    async (sessionId, { dispatch, rejectWithValue }) => {
        try {
            await axios.delete(`/users/sessions/${sessionId}`);
            dispatch(fetchSessions());
            return sessionId;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to revoke session");
        }
    }
);

export const revokeOtherSessions = createAsyncThunk(
    "user/revokeOtherSessions",
    async (_, { dispatch, rejectWithValue }) => {
        try {
            await axios.delete("/users/sessions/other");
            dispatch(fetchSessions());
            return true;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to revoke other sessions");
        }
    }
);

/* =========================================================
   AVATAR VERSIONING
========================================================= */

export const restoreAvatarVersion = createAsyncThunk(
    "user/restoreAvatarVersion",
    async (versionId, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.put(`/users/profile/avatar/${versionId}`);
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to restore avatar version");
        }
    }
);

export const deleteAvatarVersion = createAsyncThunk(
    "user/deleteAvatarVersion",
    async (versionId, { dispatch, rejectWithValue }) => {
        try {
            const res = await axios.delete(`/users/profile/avatar/${versionId}`);
            const userData = res.data?.data || res.data;
            dispatch(setAuthUser(userData));
            return userData;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to delete avatar version");
        }
    }
);


/* =========================================================
   SAVED ADDRESS BOOK (Multi-Address with Quantifier + Default)
========================================================= */
export const fetchSavedAddresses = createAsyncThunk(
    "user/fetchSavedAddresses",
    async (_, { rejectWithValue }) => {
        try {
            const res = await axios.get("/users/addresses");
            return res.data?.data?.addresses || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch saved addresses");
        }
    }
);

export const addSavedAddress = createAsyncThunk(
    "user/addSavedAddress",
    async (payload, { rejectWithValue }) => {
        try {
            const res = await axios.post("/users/addresses", payload);
            return res.data?.data?.addresses || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to save address");
        }
    }
);

export const updateSavedAddress = createAsyncThunk(
    "user/updateSavedAddress",
    async ({ id, ...payload }, { rejectWithValue }) => {
        try {
            const res = await axios.put(`/users/addresses/${id}`, payload);
            return res.data?.data?.addresses || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to update address");
        }
    }
);

export const setDefaultSavedAddress = createAsyncThunk(
    "user/setDefaultSavedAddress",
    async (id, { rejectWithValue }) => {
        try {
            const res = await axios.put(`/users/addresses/${id}/default`);
            return res.data?.data?.addresses || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to set default address");
        }
    }
);

export const removeSavedAddress = createAsyncThunk(
    "user/removeSavedAddress",
    async (id, { rejectWithValue }) => {
        try {
            const res = await axios.delete(`/users/addresses/${id}`);
            return res.data?.data?.addresses || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to remove address");
        }
    }
);

/* =========================================================
   PASSKEY (WebAuthn) MANAGEMENT
========================================================= */
export const fetchPasskeys = createAsyncThunk(
    "user/fetchPasskeys",
    async (_, { rejectWithValue }) => {
        try {
            const res = await axios.get("/users/security/passkeys");
            return res.data?.data?.passkeys || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch passkeys");
        }
    }
);

export const getPasskeyRegistrationOptions = createAsyncThunk(
    "user/getPasskeyRegistrationOptions",
    async (_, { rejectWithValue }) => {
        try {
            const res = await axios.get("/users/security/passkeys/registration-options");
            return res.data?.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to get registration options");
        }
    }
);

export const registerPasskey = createAsyncThunk(
    "user/registerPasskey",
    async ({ credential, passkeyName }, { rejectWithValue }) => {
        try {
            const res = await axios.post("/users/security/passkeys/register", { credential, passkeyName });
            return res.data?.data?.passkey;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to register passkey");
        }
    }
);

export const renamePasskey = createAsyncThunk(
    "user/renamePasskey",
    async ({ id, name }, { rejectWithValue }) => {
        try {
            const res = await axios.put(`/users/security/passkeys/${id}`, { name });
            return res.data?.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to rename passkey");
        }
    }
);

export const removePasskey = createAsyncThunk(
    "user/removePasskey",
    async (id, { rejectWithValue }) => {
        try {
            await axios.delete(`/users/security/passkeys/${id}`);
            return id;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to remove passkey");
        }
    }
);

/* =========================================================
   SAVED EVENTS / BOOKMARKS & RECENT ACTIVITY
========================================================= */
export const fetchSavedEvents = createAsyncThunk(
    "user/fetchSavedEvents",
    async (_, { rejectWithValue }) => {
        try {
            const res = await axios.get("/users/saved-events");
            return res.data?.data || { savedEvents: [], savedEventIds: [] };
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch saved events");
        }
    }
);

export const toggleSavedEvent = createAsyncThunk(
    "user/toggleSavedEvent",
    async (arg, { rejectWithValue }) => {
        const eventId = typeof arg === "object" && arg !== null ? (arg.eventId || arg._id) : arg;
        try {
            const res = await axios.post(`/users/saved-events/${eventId}`);
            const data = res.data?.data || {};
            const savedEvents = data.savedEvents || [];
            const savedEventIds =
                data.savedEventIds || savedEvents.map((e) => String(e?._id || e)).filter(Boolean);
            const isSaved =
                typeof data.saved === "boolean"
                    ? data.saved
                    : savedEventIds.includes(String(eventId));
            const action = isSaved ? "saved" : "removed";
            const message =
                res.data?.message ||
                (isSaved ? "Saved to bookmarks" : "Removed from bookmarks");

            return {
                eventId: String(eventId),
                savedEvents,
                savedEventIds,
                action,
                message,
            };
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to update saved event");
        }
    }
);

export const fetchUserActivity = createAsyncThunk(
    "user/fetchUserActivity",
    async (_, { rejectWithValue }) => {
        try {
            const res = await axios.get("/users/activity");
            return res.data?.data?.activities || [];
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Failed to fetch activity feed");
        }
    }
);

/* =========================================================
   SLICE
========================================================= */
const extractSavedIds = (items) =>
    Array.isArray(items)
        ? items.map((item) => String(item?._id || item)).filter(Boolean)
        : [];

const initialAuthUser = getAuthUser();

const PROFILE_SETTINGS_ACTIONS = new Set([
    "user/updateProfile",
    "user/updateOrganizerProfile",
    "user/updateSettings",
    "user/updateBilling",
    "user/updatePassword",
    "user/updateTwoFactor",
    "user/setup2FA",
    "user/verify2FA",
    "user/disable2FA",
    "user/restoreAvatarVersion",
    "user/deleteAvatarVersion",
]);

const getActionPrefix = (type) => {
    const parts = String(type || "").split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : "";
};

const userSlice = createSlice({
    name: "user",
    initialState: {
        loading: false,
        error: null,
        success: false,
        sessionsLoading: false,
        sessionsError: null,
        addressesLoading: false,
        addressesError: null,
        passkeys: [],
        passkeysLoading: false,
        passkeysError: null,
        activityLoading: false,
        activityError: null,
        savedEventsLoading: false,
        savedEventsError: null,
        savedEvents: [],
        savedEventIds: extractSavedIds(initialAuthUser?.savedEvents),
        savedRollback: {},
        bookmarkToast: null,
        activities: [],
    },

    reducers: {
        clearBookmarkToast(state) {
            state.bookmarkToast = null;
        },
    },

    extraReducers: (builder) => {
        builder
            .addCase(fetchSavedEvents.pending, (state) => {
                state.savedEventsLoading = true;
                state.savedEventsError = null;
            })
            .addCase(fetchSavedEvents.fulfilled, (state, action) => {
                state.savedEventsLoading = false;
                state.savedEvents = action.payload?.savedEvents || [];
                state.savedEventIds =
                    action.payload?.savedEventIds ||
                    extractSavedIds(action.payload?.savedEvents);
            })
            .addCase(fetchSavedEvents.rejected, (state, action) => {
                state.savedEventsLoading = false;
                state.savedEventsError = action.payload || "Failed to fetch saved events";
            })
            .addCase(toggleSavedEvent.pending, (state, action) => {
                const rawArg = action.meta.arg;
                const targetId = String(
                    typeof rawArg === "object" && rawArg !== null
                        ? rawArg.eventId || rawArg._id || ""
                        : rawArg || ""
                );
                if (!targetId) return;

                const isCurrentlySaved =
                    state.savedEventIds.includes(targetId) ||
                    state.savedEvents.some((ev) => String(ev?._id || ev) === targetId);

                state.savedRollback[action.meta.requestId] = {
                    savedEvents: [...state.savedEvents],
                    savedEventIds: [...state.savedEventIds],
                };

                if (isCurrentlySaved) {
                    state.savedEventIds = state.savedEventIds.filter((id) => id !== targetId);
                    state.savedEvents = state.savedEvents.filter(
                        (ev) => String(ev?._id || ev) !== targetId
                    );
                    state.bookmarkToast = {
                        id: action.meta.requestId,
                        message: "Removed from bookmarks",
                        type: "info",
                    };
                } else {
                    if (!state.savedEventIds.includes(targetId)) {
                        state.savedEventIds.push(targetId);
                    }
                    if (typeof rawArg === "object" && rawArg?.event?._id) {
                        const alreadyInList = state.savedEvents.some(
                            (ev) => String(ev?._id || ev) === targetId
                        );
                        if (!alreadyInList) {
                            state.savedEvents.unshift(rawArg.event);
                        }
                    }
                    state.bookmarkToast = {
                        id: action.meta.requestId,
                        message: "Saved to bookmarks",
                        type: "success",
                    };
                }
            })
            .addCase(toggleSavedEvent.fulfilled, (state, action) => {
                delete state.savedRollback[action.meta.requestId];
                state.savedEvents = action.payload?.savedEvents || [];
                state.savedEventIds =
                    action.payload?.savedEventIds ||
                    extractSavedIds(action.payload?.savedEvents);
            })
            .addCase(toggleSavedEvent.rejected, (state, action) => {
                const snapshot = state.savedRollback[action.meta.requestId];
                if (snapshot) {
                    state.savedEvents = snapshot.savedEvents;
                    state.savedEventIds = snapshot.savedEventIds;
                    delete state.savedRollback[action.meta.requestId];
                }
                state.bookmarkToast = {
                    id: `${action.meta.requestId}_error`,
                    message:
                        typeof action.payload === "string"
                            ? action.payload
                            : "Failed to update bookmark",
                    type: "error",
                };
            })
            .addCase(fetchUserActivity.pending, (state) => {
                state.activityLoading = true;
                state.activityError = null;
            })
            .addCase(fetchUserActivity.fulfilled, (state, action) => {
                state.activityLoading = false;
                state.activities = action.payload || [];
            })
            .addCase(fetchUserActivity.rejected, (state, action) => {
                state.activityLoading = false;
                state.activityError = action.payload || "Failed to fetch activity feed";
            })
            .addCase(fetchPasskeys.pending, (state) => {
                state.passkeysLoading = true;
                state.passkeysError = null;
            })
            .addCase(fetchPasskeys.fulfilled, (state, action) => {
                state.passkeysLoading = false;
                state.passkeys = Array.isArray(action.payload) ? action.payload : [];
            })
            .addCase(fetchPasskeys.rejected, (state, action) => {
                state.passkeysLoading = false;
                state.passkeysError = action.payload || "Failed to fetch passkeys";
            })
            .addCase(registerPasskey.pending, (state) => {
                state.passkeysLoading = true;
                state.passkeysError = null;
            })
            .addCase(registerPasskey.fulfilled, (state, action) => {
                state.passkeysLoading = false;
                if (action.payload) {
                    state.passkeys = [...state.passkeys, action.payload];
                }
            })
            .addCase(registerPasskey.rejected, (state, action) => {
                state.passkeysLoading = false;
                state.passkeysError = action.payload || "Failed to register passkey";
            })
            .addCase(renamePasskey.pending, (state) => {
                state.passkeysLoading = true;
                state.passkeysError = null;
            })
            .addCase(renamePasskey.fulfilled, (state, action) => {
                state.passkeysLoading = false;
                const updated = action.payload;
                if (updated?._id) {
                    state.passkeys = state.passkeys.map((pk) =>
                        String(pk._id) === String(updated._id) ? { ...pk, ...updated } : pk
                    );
                }
            })
            .addCase(renamePasskey.rejected, (state, action) => {
                state.passkeysLoading = false;
                state.passkeysError = action.payload || "Failed to rename passkey";
            })
            .addCase(removePasskey.pending, (state) => {
                state.passkeysLoading = true;
                state.passkeysError = null;
            })
            .addCase(removePasskey.fulfilled, (state, action) => {
                state.passkeysLoading = false;
                state.passkeys = state.passkeys.filter(
                    (pk) => String(pk._id) !== String(action.payload)
                );
            })
            .addCase(removePasskey.rejected, (state, action) => {
                state.passkeysLoading = false;
                state.passkeysError = action.payload || "Failed to remove passkey";
            })
            .addMatcher(
                (action) =>
                    action.type.startsWith("user/") &&
                    (action.type.includes("Session") || action.type.includes("Sessions")) &&
                    action.type.endsWith("/pending"),
                (state) => {
                    state.sessionsLoading = true;
                    state.sessionsError = null;
                }
            )
            .addMatcher(
                (action) =>
                    action.type.startsWith("user/") &&
                    (action.type.includes("Session") || action.type.includes("Sessions")) &&
                    action.type.endsWith("/fulfilled"),
                (state) => {
                    state.sessionsLoading = false;
                }
            )
            .addMatcher(
                (action) =>
                    action.type.startsWith("user/") &&
                    (action.type.includes("Session") || action.type.includes("Sessions")) &&
                    action.type.endsWith("/rejected"),
                (state, action) => {
                    state.sessionsLoading = false;
                    state.sessionsError = action.payload || "Session operation failed";
                }
            )
            .addMatcher(
                (action) =>
                    action.type.startsWith("user/") &&
                    action.type.includes("SavedAddress") &&
                    action.type.endsWith("/pending"),
                (state) => {
                    state.addressesLoading = true;
                    state.addressesError = null;
                }
            )
            .addMatcher(
                (action) =>
                    action.type.startsWith("user/") &&
                    action.type.includes("SavedAddress") &&
                    action.type.endsWith("/fulfilled"),
                (state) => {
                    state.addressesLoading = false;
                }
            )
            .addMatcher(
                (action) =>
                    action.type.startsWith("user/") &&
                    action.type.includes("SavedAddress") &&
                    action.type.endsWith("/rejected"),
                (state, action) => {
                    state.addressesLoading = false;
                    state.addressesError = action.payload || "Address operation failed";
                }
            )
            .addMatcher(
                (action) => action.type === "auth/logout" || action.type === "auth/clearAuthState",
                (state) => {
                    state.savedEvents = [];
                    state.savedEventIds = [];
                    state.savedRollback = {};
                    state.bookmarkToast = null;
                    state.activities = [];
                    state.passkeys = [];
                }
            )
            .addMatcher(
                (action) =>
                    action.type === "auth/setAuthUser" ||
                    action.type === "auth/login/fulfilled" ||
                    action.type === "auth/verify2FALogin/fulfilled" ||
                    action.type === "auth/authenticateWithPasskey/fulfilled" ||
                    action.type === "auth/exchangeOAuthCode/fulfilled" ||
                    action.type === "auth/verifyGoogleConnectOtp/fulfilled" ||
                    action.type === "auth/register/fulfilled",
                (state, action) => {
                    const userObj = action.payload?.user || action.payload;
                    if (userObj && Array.isArray(userObj.savedEvents)) {
                        state.savedEventIds = extractSavedIds(userObj.savedEvents);
                    }
                }
            )

            /* ---------- PROFILE/SETTINGS PENDING ---------- */
            .addMatcher(
                (action) =>
                    action.type.endsWith("/pending") &&
                    PROFILE_SETTINGS_ACTIONS.has(getActionPrefix(action.type)),
                (state) => {
                    state.loading = true;
                    state.error = null;
                    state.success = false;
                }
            )

            /* ---------- PROFILE/SETTINGS FULFILLED ---------- */
            .addMatcher(
                (action) =>
                    action.type.endsWith("/fulfilled") &&
                    PROFILE_SETTINGS_ACTIONS.has(getActionPrefix(action.type)),
                (state) => {
                    state.loading = false;
                    state.success = true;
                }
            )

            /* ---------- PROFILE/SETTINGS REJECTED ---------- */
            .addMatcher(
                (action) =>
                    action.type.endsWith("/rejected") &&
                    PROFILE_SETTINGS_ACTIONS.has(getActionPrefix(action.type)),
                (state, action) => {
                    state.loading = false;
                    state.error = action.payload || "Something went wrong";
                }
            );
    },
});

export const { clearBookmarkToast } = userSlice.actions;

export default userSlice.reducer;