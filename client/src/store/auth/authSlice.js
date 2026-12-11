import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api, { getClientSessionId } from "../../api/axios";
import {
    getAuthUser,
    setAuthUser as saveAuthUser,
    setAuthToken,
    clearAuthSession,
    clearPendingPayment,
    clearLastBookingId,
} from "../../utils/storage";

function extractAuthRejection(err, fallbackMsg) {
    const data = err.response?.data;
    const nested = data?.data;
    const code = data?.code || nested?.code;
    if (code === "ACCOUNT_SUSPENDED") {
        return {
            code: "ACCOUNT_SUSPENDED",
            message:
                data?.message ||
                nested?.message ||
                "Your account has been suspended. Please contact support.",
            reason: data?.reason || nested?.reason || null,
            suspendedAt: data?.suspendedAt || nested?.suspendedAt || null,
        };
    }
    return data?.message || fallbackMsg;
}

function applyAuthRejection(state, action, fallbackMsg) {
    state.loading = false;
    const payload = action.payload;
    if (payload && typeof payload === "object" && payload.code === "ACCOUNT_SUSPENDED") {
        state.error = payload.message || fallbackMsg;
        state.suspendedAccount = payload;
    } else {
        state.error = typeof payload === "string" ? payload : payload?.message || fallbackMsg;
        state.suspendedAccount = null;
    }
}

/* ---------------- LOGIN ---------------- */
export const login = createAsyncThunk(
    "auth/login",
    async ({ identifier, password }, { rejectWithValue }) => {
        try {
            const sessionId = getClientSessionId();
            const res = await api.post("/auth/login", {
                identifier,
                password,
                sessionId,
            });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(extractAuthRejection(err, "Login failed"));
        }
    }
);

/* ---------------- VERIFY 2FA LOGIN ---------------- */
export const verify2FALogin = createAsyncThunk(
    "auth/verify2FALogin",
    async ({ tempToken, token }, { rejectWithValue }) => {
        try {
            const sessionId = getClientSessionId();
            const res = await api.post("/auth/verify-2fa", {
                tempToken,
                token,
                sessionId,
            });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(extractAuthRejection(err, "Invalid 2FA code"));
        }
    }
);

/* ---------------- REGISTER ---------------- */
export const register = createAsyncThunk(
    "auth/register",
    async (payload, { rejectWithValue }) => {
        try {
            const res = await api.post("/auth/register", payload);
            return res.data.data;
        } catch (err) {
            return rejectWithValue(err.response?.data?.message || "Registration failed");
        }
    }
);

/* ---------------- PASSKEY AUTHENTICATION (WebAuthn) ---------------- */
export const getPasskeyAuthenticationOptions = createAsyncThunk(
    "auth/getPasskeyAuthenticationOptions",
    async (arg, { rejectWithValue }) => {
        try {
            const params =
                typeof arg === "object" && arg !== null
                    ? arg
                    : arg
                    ? { identifier: arg }
                    : {};
            const res = await api.get("/auth/passkey/authentication-options", {
                params,
            });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(extractAuthRejection(err, "Failed to get passkey options"));
        }
    }
);

export const authenticateWithPasskey = createAsyncThunk(
    "auth/authenticateWithPasskey",
    async ({ credential, challengeToken }, { rejectWithValue }) => {
        try {
            const sessionId = getClientSessionId();
            const res = await api.post("/auth/passkey/authenticate", {
                credential,
                ...(challengeToken ? { challengeToken } : {}),
                sessionId,
            });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(extractAuthRejection(err, "Passkey authentication failed"));
        }
    }
);

/* ---------------- OAUTH EXCHANGE & GOOGLE OTP CONNECT ---------------- */
export const exchangeOAuthCode = createAsyncThunk(
    "auth/exchangeOAuthCode",
    async ({ code }, { rejectWithValue }) => {
        try {
            const sessionId = getClientSessionId();
            const res = await api.post("/auth/oauth/exchange", {
                code,
                sessionId,
            });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(extractAuthRejection(err, "OAuth sign-in failed"));
        }
    }
);

export const verifyGoogleConnectOtp = createAsyncThunk(
    "auth/verifyGoogleConnectOtp",
    async ({ challengeToken, otp }, { rejectWithValue }) => {
        try {
            const sessionId = getClientSessionId();
            const res = await api.post("/auth/oauth/verify-connect-otp", {
                challengeToken,
                otp,
                sessionId,
            });
            return res.data.data;
        } catch (err) {
            return rejectWithValue(
                extractAuthRejection(err, "Invalid or expired verification code")
            );
        }
    }
);

export const resendGoogleConnectOtp = createAsyncThunk(
    "auth/resendGoogleConnectOtp",
    async ({ challengeToken }, { rejectWithValue }) => {
        try {
            const res = await api.post("/auth/oauth/resend-connect-otp", {
                challengeToken,
            });
            return res.data?.data ?? res.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to resend verification code"
            );
        }
    }
);

export const disconnectGoogleAccount = createAsyncThunk(
    "auth/disconnectGoogleAccount",
    async (_, { rejectWithValue }) => {
        try {
            const res = await api.post("/users/oauth/google/disconnect");
            return res.data?.data ?? res.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to disconnect Google account"
            );
        }
    }
);

/* ---------------- CHECK EMAIL ---------------- */
export const checkEmailAvailability = createAsyncThunk(
    "auth/checkEmail",
    async (email, { rejectWithValue }) => {
        try {
            const res = await api.get(
                `/auth/check-availability`,
                { params: { field: "email", value: email } }
            );
            return res.data.data.available;
        } catch {
            return rejectWithValue(false);
        }
    }
);

/* ---------------- CHECK USER ID ---------------- */
export const checkUserIdAvailability = createAsyncThunk(
    "auth/checkUserId",
    async (arg, { rejectWithValue, signal: thunkSignal }) => {
        const isObj = typeof arg === "object" && arg !== null;
        const userId = isObj ? arg.userId : arg;
        const signal = (isObj && arg.signal) || thunkSignal;
        try {
            const res = await api.get(
                `/auth/check-availability`,
                {
                    params: { field: "userId", value: userId },
                    signal,
                }
            );
            return res.data?.data;
        } catch (err) {
            if (err.name === "CanceledError" || err.code === "ERR_CANCELED") {
                return rejectWithValue({ isCanceled: true });
            }
            return rejectWithValue(err.response?.data?.message || "Check failed");
        }
    }
);

/* ---------------- SLICE ---------------- */

const storedUser = getAuthUser();

const authSlice = createSlice({
    name: "auth",
    initialState: {
        user: storedUser || null,
        loading: false,
        error: null,
        suspendedAccount: null,
        requires2FA: false,
        tempToken: null,
        savedEventsRollback: {},
        availability: {
            email: null,
            userId: null,
            userIdReason: null,
            checking: false,
            checkingUserId: false,
        },
    },
    reducers: {
        clearAuthState(state) {
            state.user = null;
            state.loading = false;
            state.error = null;
            state.suspendedAccount = null;
            state.requires2FA = false;
            state.tempToken = null;
            state.savedEventsRollback = {};
            clearAuthSession();
            clearPendingPayment();
            clearLastBookingId();
        },
        logout(state) {
            state.user = null;
            state.error = null;
            state.suspendedAccount = null;
            state.requires2FA = false;
            state.tempToken = null;
            state.savedEventsRollback = {};
            clearAuthSession();
            clearPendingPayment();
            clearLastBookingId();
            api.post("/auth/logout").catch(() => {});
        },
        reset2FA(state) {
            state.requires2FA = false;
            state.tempToken = null;
        },
        resetEmailAvailability(state) {
            state.availability.email = null;
        },
        resetUserIdAvailability(state) {
            state.availability.userId = null;
            state.availability.userIdReason = null;
            state.availability.checkingUserId = false;
        },
        setAuthUser(state, action) {
            state.user = action.payload;
            saveAuthUser(action.payload);
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(login.pending, (state) => {
                state.loading = true;
                state.error = null;
                state.suspendedAccount = null;
            })
            .addCase(login.fulfilled, (state, action) => {
                state.loading = false;
                state.suspendedAccount = null;
                if (action.payload.requires2FA) {
                    state.requires2FA = true;
                    state.tempToken = action.payload.tempToken;
                } else {
                    state.requires2FA = false;
                    state.tempToken = null;
                    state.user = action.payload.user;
                    saveAuthUser(action.payload.user);
                    setAuthToken(action.payload.token);
                }
            })
            .addCase(login.rejected, (state, action) => {
                applyAuthRejection(state, action, "Login failed");
            })

            .addCase(verify2FALogin.pending, (state) => {
                state.loading = true;
                state.error = null;
                state.suspendedAccount = null;
            })
            .addCase(verify2FALogin.fulfilled, (state, action) => {
                state.loading = false;
                state.suspendedAccount = null;
                state.requires2FA = false;
                state.tempToken = null;
                state.user = action.payload.user;
                saveAuthUser(action.payload.user);
                setAuthToken(action.payload.token);
            })
            .addCase(verify2FALogin.rejected, (state, action) => {
                applyAuthRejection(state, action, "Invalid 2FA code");
            })

            .addCase(authenticateWithPasskey.pending, (state) => {
                state.loading = true;
                state.error = null;
                state.suspendedAccount = null;
            })
            .addCase(authenticateWithPasskey.fulfilled, (state, action) => {
                state.loading = false;
                state.suspendedAccount = null;
                state.requires2FA = false;
                state.tempToken = null;
                state.user = action.payload.user;
                saveAuthUser(action.payload.user);
                setAuthToken(action.payload.token);
            })
            .addCase(authenticateWithPasskey.rejected, (state, action) => {
                applyAuthRejection(state, action, "Passkey authentication failed");
            })

            .addCase(exchangeOAuthCode.pending, (state) => {
                state.loading = true;
                state.error = null;
                state.suspendedAccount = null;
            })
            .addCase(exchangeOAuthCode.fulfilled, (state, action) => {
                state.loading = false;
                state.suspendedAccount = null;
                state.requires2FA = false;
                state.tempToken = null;
                state.user = action.payload.user;
                saveAuthUser(action.payload.user);
                setAuthToken(action.payload.token);
            })
            .addCase(exchangeOAuthCode.rejected, (state, action) => {
                applyAuthRejection(state, action, "OAuth sign-in failed");
            })

            .addCase(verifyGoogleConnectOtp.pending, (state) => {
                state.loading = true;
                state.error = null;
                state.suspendedAccount = null;
            })
            .addCase(verifyGoogleConnectOtp.fulfilled, (state, action) => {
                state.loading = false;
                state.suspendedAccount = null;
                state.requires2FA = false;
                state.tempToken = null;
                state.user = action.payload.user;
                saveAuthUser(action.payload.user);
                setAuthToken(action.payload.token);
            })
            .addCase(verifyGoogleConnectOtp.rejected, (state, action) => {
                applyAuthRejection(state, action, "Invalid or expired verification code");
            })

            .addCase(disconnectGoogleAccount.fulfilled, (state, action) => {
                const payload = action.payload;
                if (payload?.user) {
                    state.user = payload.user;
                    saveAuthUser(payload.user);
                } else if (payload?._id) {
                    state.user = payload;
                    saveAuthUser(payload);
                } else if (state.user) {
                    state.user = {
                        ...state.user,
                        oauth: {
                            ...(state.user.oauth || {}),
                            ...(payload?.oauth || {}),
                            googleId: undefined,
                            googleEmail: undefined,
                            googleConnected: false,
                            providers: Array.isArray(state.user.oauth?.providers)
                                ? state.user.oauth.providers.filter((p) => p !== "google")
                                : [],
                        },
                    };
                    saveAuthUser(state.user);
                }
            })

            .addCase(register.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(register.fulfilled, (state, action) => {
                state.loading = false;
                state.user = action.payload.user;
                saveAuthUser(action.payload.user);
                setAuthToken(action.payload.token);
            })
            .addCase(register.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })

            .addCase(checkEmailAvailability.pending, (state) => {
                state.availability.checking = true;
            })
            .addCase(checkEmailAvailability.fulfilled, (state, action) => {
                state.availability.checking = false;
                state.availability.email = action.payload;
            })
            .addCase(checkEmailAvailability.rejected, (state) => {
                state.availability.checking = false;
                state.availability.email = false;
            })

            .addCase(checkUserIdAvailability.pending, (state) => {
                state.availability.checking = true;
                state.availability.checkingUserId = true;
            })
            .addCase(checkUserIdAvailability.fulfilled, (state, action) => {
                state.availability.checking = false;
                state.availability.checkingUserId = false;
                const data = action.payload;
                state.availability.userId = typeof data === "boolean" ? data : Boolean(data?.available);
                state.availability.userIdReason = data?.reason || null;
            })
            .addCase(checkUserIdAvailability.rejected, (state, action) => {
                state.availability.checking = false;
                state.availability.checkingUserId = false;
                // If request was canceled/aborted due to new input, do not overwrite state with failure
                if (action.payload?.isCanceled) {
                    return;
                }
                state.availability.userId = false;
                state.availability.userIdReason = typeof action.payload === "string" ? action.payload : "Check failed";
            })

            .addCase("user/fetchSavedEvents/fulfilled", (state, action) => {
                if (!state.user) return;
                const savedIds =
                    action.payload?.savedEventIds ||
                    (action.payload?.savedEvents || []).map((ev) => String(ev?._id || ev)).filter(Boolean);
                state.user.savedEvents = savedIds;
                saveAuthUser(state.user);
            })
            .addCase("user/toggleSavedEvent/pending", (state, action) => {
                if (!state.user) return;
                const rawArg = action.meta?.arg;
                const targetId = String(
                    typeof rawArg === "object" && rawArg !== null
                        ? rawArg.eventId || rawArg._id || ""
                        : rawArg || ""
                );
                if (!targetId) return;

                const currentSaved = Array.isArray(state.user.savedEvents)
                    ? state.user.savedEvents
                    : [];
                state.savedEventsRollback = {
                    ...(state.savedEventsRollback || {}),
                    [action.meta.requestId]: [...currentSaved],
                };
                const exists = currentSaved.some((id) => String(id?._id || id) === targetId);
                state.user.savedEvents = exists
                    ? currentSaved.filter((id) => String(id?._id || id) !== targetId)
                    : [...currentSaved, targetId];
            })
            .addCase("user/toggleSavedEvent/fulfilled", (state, action) => {
                if (state.savedEventsRollback && action.meta?.requestId) {
                    delete state.savedEventsRollback[action.meta.requestId];
                }
                if (!state.user) return;
                const savedIds =
                    action.payload?.savedEventIds ||
                    (action.payload?.savedEvents || []).map((ev) => String(ev?._id || ev)).filter(Boolean);
                state.user.savedEvents = savedIds;
                saveAuthUser(state.user);
            })
            .addCase("user/toggleSavedEvent/rejected", (state, action) => {
                const reqId = action.meta?.requestId;
                const rollback = reqId ? state.savedEventsRollback?.[reqId] : null;
                if (state.savedEventsRollback && reqId) {
                    delete state.savedEventsRollback[reqId];
                }
                if (state.user && Array.isArray(rollback)) {
                    state.user.savedEvents = rollback;
                }
            });
    },
});

export const {
    clearAuthState,
    logout,
    reset2FA,
    resetEmailAvailability,
    resetUserIdAvailability,
    setAuthUser,
} = authSlice.actions;

export default authSlice.reducer;
