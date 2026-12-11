import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { detectGuestPreferences } from "../../utils/preferenceDatasets";
import { setAppLanguage } from "../../utils/i18n";
import { updateSettings } from "../user/userSlice";
import { applyTheme, THEMES, DEFAULT_THEME } from "../../utils/theme";
import {
    DEFAULT_DATE_FORMAT,
    SUPPORTED_DATE_FORMATS,
    setActiveDateFormat,
} from "../../utils/dateUtils";
import {
    DEFAULT_NUMBER_FORMAT,
    SUPPORTED_NUMBER_FORMATS,
    setActiveNumberFormat,
} from "../../utils/currency";
import {
    getStoredGuestPreferences,
    setStoredGuestPreferences,
    clearStoredGuestPreferences,
    getAuthUser,
} from "../../utils/storage";

const detected = detectGuestPreferences();
const storedGuest = getStoredGuestPreferences();
const storedAuth = getAuthUser();
const authPrefs = storedAuth?.settings?.preferences;

const initialLanguage = authPrefs?.language || storedGuest?.language || detected.language || "en";
const initialCurrency = authPrefs?.currency || storedGuest?.currency || detected.currency || "INR";
const initialTimezone = authPrefs?.timezone || storedGuest?.timezone || detected.timezone || "Asia/Kolkata";
const initialTheme = authPrefs?.theme || storedGuest?.theme || DEFAULT_THEME;
const initialDateFormat =
    authPrefs?.dateFormat || storedGuest?.dateFormat || detected.dateFormat || DEFAULT_DATE_FORMAT;
const initialNumberFormat =
    authPrefs?.numberFormat || storedGuest?.numberFormat || detected.numberFormat || DEFAULT_NUMBER_FORMAT;

// Apply initial language, theme, date format, and number format
setAppLanguage(initialLanguage);
applyTheme(initialTheme);
setActiveDateFormat(initialDateFormat);
setActiveNumberFormat(initialNumberFormat);

// Silently persist auto-detected guest preferences on first visit so guests are never blocked by a modal
if (!authPrefs && !storedGuest) {
    setStoredGuestPreferences({
        language: initialLanguage,
        currency: initialCurrency,
        timezone: initialTimezone,
        theme: initialTheme,
        dateFormat: initialDateFormat,
        numberFormat: initialNumberFormat,
    });
}

const initialState = {
    language: initialLanguage,
    currency: initialCurrency,
    timezone: initialTimezone,
    theme: initialTheme,
    dateFormat: initialDateFormat,
    numberFormat: initialNumberFormat,
    source: authPrefs ? "authenticated" : "guest", // "authenticated" | "guest" | "detected"
    hasConfirmedGuestPreferences: true,
    isGuestModalOpen: false,
    guestModalMode: "detected", // "detected" | "custom"
    detectedPreferences: detected,
    saving: false,
    error: null,
};

/**
 * Async thunk to save preferences across either Authenticated (DB) or Guest (Cookie + sessionStorage)
 */
export const savePreferences = createAsyncThunk(
    "preferences/savePreferences",
    async (newPreferences, { getState, dispatch, rejectWithValue }) => {
        const state = getState();
        const authUser = state.auth?.user;

        const payload = {
            language: newPreferences.language || state.preferences.language,
            currency: newPreferences.currency || state.preferences.currency,
            timezone: newPreferences.timezone || state.preferences.timezone,
            theme: newPreferences.theme || state.preferences.theme || DEFAULT_THEME,
            dateFormat: newPreferences.dateFormat || state.preferences.dateFormat || DEFAULT_DATE_FORMAT,
            numberFormat: newPreferences.numberFormat || state.preferences.numberFormat || DEFAULT_NUMBER_FORMAT,
        };

        if (authUser) {
            try {
                await dispatch(updateSettings({ preferences: payload })).unwrap();
                clearStoredGuestPreferences();
                applyTheme(payload.theme);
                setActiveDateFormat(payload.dateFormat);
                setActiveNumberFormat(payload.numberFormat);
                return { ...payload, source: "authenticated" };
            } catch (err) {
                return rejectWithValue(typeof err === "string" ? err : "Failed to update preferences");
            }
        } else {
            try {
                setStoredGuestPreferences(payload);
                applyTheme(payload.theme);
                setActiveDateFormat(payload.dateFormat);
                setActiveNumberFormat(payload.numberFormat);
                return { ...payload, source: "guest" };
            } catch {
                return rejectWithValue("Failed to save guest preferences locally");
            }
        }
    }
);

const preferenceSlice = createSlice({
    name: "preferences",
    initialState,
    reducers: {
        setPreferences(state, action) {
            const { language, currency, timezone, theme, dateFormat, numberFormat } = action.payload;
            if (language) {
                state.language = language;
                setAppLanguage(language);
            }
            if (currency) state.currency = currency;
            if (timezone) state.timezone = timezone;
            if (theme && THEMES.includes(theme)) {
                state.theme = theme;
                applyTheme(theme);
            }
            if (dateFormat && SUPPORTED_DATE_FORMATS.includes(dateFormat)) {
                state.dateFormat = dateFormat;
                setActiveDateFormat(dateFormat);
            }
            if (numberFormat && SUPPORTED_NUMBER_FORMATS.includes(numberFormat)) {
                state.numberFormat = numberFormat;
                setActiveNumberFormat(numberFormat);
            }
        },

        confirmGuestPreferences(state, action) {
            const { language, currency, timezone, theme, dateFormat, numberFormat } = action.payload;
            state.language = language || state.detectedPreferences.language;
            state.currency = currency || state.detectedPreferences.currency || "INR";
            state.timezone = timezone || state.detectedPreferences.timezone;
            state.theme = theme || state.theme || DEFAULT_THEME;
            state.dateFormat = dateFormat || state.detectedPreferences.dateFormat || DEFAULT_DATE_FORMAT;
            state.numberFormat = numberFormat || state.detectedPreferences.numberFormat || DEFAULT_NUMBER_FORMAT;
            state.hasConfirmedGuestPreferences = true;
            state.source = "guest";
            state.isGuestModalOpen = false;

            setAppLanguage(state.language);
            applyTheme(state.theme);
            setActiveDateFormat(state.dateFormat);
            setActiveNumberFormat(state.numberFormat);

            setStoredGuestPreferences({
                language: state.language,
                currency: state.currency,
                timezone: state.timezone,
                theme: state.theme,
                dateFormat: state.dateFormat,
                numberFormat: state.numberFormat,
            });
        },

        syncWithAuthUser(state, action) {
            const user = action.payload;
            if (user) {
                const dbPrefs = user.settings?.preferences;
                if (dbPrefs) {
                    if (dbPrefs.language) state.language = dbPrefs.language;
                    if (dbPrefs.currency) state.currency = dbPrefs.currency;
                    if (dbPrefs.timezone) state.timezone = dbPrefs.timezone;
                    if (dbPrefs.theme) state.theme = dbPrefs.theme;
                    if (dbPrefs.dateFormat) state.dateFormat = dbPrefs.dateFormat;
                    if (dbPrefs.numberFormat) state.numberFormat = dbPrefs.numberFormat;
                }
                state.source = "authenticated";
                state.hasConfirmedGuestPreferences = true;
                state.isGuestModalOpen = false;
                setAppLanguage(state.language);
                applyTheme(state.theme);
                setActiveDateFormat(state.dateFormat);
                setActiveNumberFormat(state.numberFormat);
                clearStoredGuestPreferences();
            } else {
                state.source = "guest";
                const local = getStoredGuestPreferences();
                if (local) {
                    state.language = local.language;
                    state.currency = local.currency || "INR";
                    state.timezone = local.timezone;
                    state.theme = local.theme || DEFAULT_THEME;
                    state.dateFormat = local.dateFormat || DEFAULT_DATE_FORMAT;
                    state.numberFormat = local.numberFormat || DEFAULT_NUMBER_FORMAT;
                    state.hasConfirmedGuestPreferences = true;
                    state.isGuestModalOpen = false;
                } else {
                    const freshDetected = detectGuestPreferences();
                    state.language = freshDetected.language;
                    state.currency = freshDetected.currency || "INR";
                    state.timezone = freshDetected.timezone;
                    state.theme = DEFAULT_THEME;
                    state.dateFormat = freshDetected.dateFormat || DEFAULT_DATE_FORMAT;
                    state.numberFormat = freshDetected.numberFormat || DEFAULT_NUMBER_FORMAT;
                    state.detectedPreferences = freshDetected;
                    state.hasConfirmedGuestPreferences = true;
                    state.isGuestModalOpen = false;
                    state.source = "guest";
                    setStoredGuestPreferences({
                        language: state.language,
                        currency: state.currency,
                        timezone: state.timezone,
                        theme: state.theme,
                        dateFormat: state.dateFormat,
                        numberFormat: state.numberFormat,
                    });
                }
                setAppLanguage(state.language);
                applyTheme(state.theme);
                setActiveDateFormat(state.dateFormat);
                setActiveNumberFormat(state.numberFormat);
            }
        },

        openGuestModal(state, action) {
            state.guestModalMode = action.payload || "detected";
            state.isGuestModalOpen = true;
        },

        closeGuestModal(state) {
            state.isGuestModalOpen = false;
        },
    },

    extraReducers: (builder) => {
        builder
            .addCase(savePreferences.pending, (state) => {
                state.saving = true;
                state.error = null;
            })
            .addCase(savePreferences.fulfilled, (state, action) => {
                state.saving = false;
                const { language, currency, timezone, theme, dateFormat, numberFormat, source } = action.payload;
                state.language = language;
                state.currency = currency;
                state.timezone = timezone;
                if (theme) {
                    state.theme = theme;
                    applyTheme(theme);
                }
                if (dateFormat) {
                    state.dateFormat = dateFormat;
                    setActiveDateFormat(dateFormat);
                }
                if (numberFormat) {
                    state.numberFormat = numberFormat;
                    setActiveNumberFormat(numberFormat);
                }
                state.source = source;
                state.hasConfirmedGuestPreferences = true;
                state.isGuestModalOpen = false;
                setAppLanguage(language);
            })
            .addCase(savePreferences.rejected, (state, action) => {
                state.saving = false;
                state.error = action.payload;
            })
            .addMatcher(
                (action) =>
                    action.type === "auth/login/fulfilled" ||
                    action.type === "auth/verify2FALogin/fulfilled" ||
                    action.type === "auth/authenticateWithPasskey/fulfilled" ||
                    action.type === "auth/exchangeOAuthCode/fulfilled" ||
                    action.type === "auth/verifyGoogleConnectOtp/fulfilled" ||
                    action.type === "auth/register/fulfilled" ||
                    action.type === "auth/setAuthUser" ||
                    action.type === "user/getMe/fulfilled" ||
                    action.type === "user/updateSettings/fulfilled",
                (state, action) => {
                    const user = action.payload?.user || action.payload?.data || action.payload;
                    if (user?.settings?.preferences) {
                        const { language, currency, timezone, theme, dateFormat, numberFormat } = user.settings.preferences;
                        if (language) state.language = language;
                        if (currency) state.currency = currency;
                        if (timezone) state.timezone = timezone;
                        if (theme) state.theme = theme;
                        if (dateFormat) state.dateFormat = dateFormat;
                        if (numberFormat) state.numberFormat = numberFormat;
                        setAppLanguage(state.language);
                        applyTheme(state.theme);
                        setActiveDateFormat(state.dateFormat);
                        setActiveNumberFormat(state.numberFormat);
                    }
                    state.source = "authenticated";
                    state.hasConfirmedGuestPreferences = true;
                    clearStoredGuestPreferences();
                }
            )
            .addMatcher(
                (action) => action.type === "auth/logout" || action.type === "auth/clearAuthState",
                (state) => {
                    state.source = "guest";
                    const local = getStoredGuestPreferences();
                    if (local) {
                        state.language = local.language;
                        state.currency = local.currency || "INR";
                        state.timezone = local.timezone;
                        state.theme = local.theme || DEFAULT_THEME;
                        state.dateFormat = local.dateFormat || DEFAULT_DATE_FORMAT;
                        state.numberFormat = local.numberFormat || DEFAULT_NUMBER_FORMAT;
                        state.hasConfirmedGuestPreferences = true;
                        state.isGuestModalOpen = false;
                    } else {
                        const freshDetected = detectGuestPreferences();
                        state.language = freshDetected.language;
                        state.currency = freshDetected.currency || "INR";
                        state.timezone = freshDetected.timezone;
                        state.theme = DEFAULT_THEME;
                        state.dateFormat = freshDetected.dateFormat || DEFAULT_DATE_FORMAT;
                        state.numberFormat = freshDetected.numberFormat || DEFAULT_NUMBER_FORMAT;
                        state.detectedPreferences = freshDetected;
                        state.hasConfirmedGuestPreferences = true;
                        state.isGuestModalOpen = false;
                        state.source = "guest";
                        setStoredGuestPreferences({
                            language: state.language,
                            currency: state.currency,
                            timezone: state.timezone,
                            theme: state.theme,
                            dateFormat: state.dateFormat,
                            numberFormat: state.numberFormat,
                        });
                    }
                    setAppLanguage(state.language);
                    applyTheme(state.theme);
                    setActiveDateFormat(state.dateFormat);
                    setActiveNumberFormat(state.numberFormat);
                }
            );
    },
});

export const {
    setPreferences,
    confirmGuestPreferences,
    syncWithAuthUser,
    openGuestModal,
    closeGuestModal,
} = preferenceSlice.actions;

export default preferenceSlice.reducer;
