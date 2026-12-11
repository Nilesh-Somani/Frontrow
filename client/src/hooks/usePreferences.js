import { useDispatch, useSelector } from "react-redux";
import { useCallback, useEffect, useState } from "react";
import {
    savePreferences,
    confirmGuestPreferences,
    openGuestModal,
    closeGuestModal,
    setPreferences,
} from "../store/preferences/preferenceSlice";
import { t, isLikelyLanguageCode } from "../utils/i18n";
import { subscribeTranslations } from "../locales/index.js";
import { DEFAULT_DATE_FORMAT } from "../utils/dateUtils";
import { DEFAULT_NUMBER_FORMAT, formatNumber as utilFormatNumber } from "../utils/currency";
import {
    formatDate as tzFormatDate,
    formatTime as tzFormatTime,
    formatDateTimeInTimezone as tzFormatDateTime,
    formatEventSchedule as tzFormatEventSchedule,
} from "../utils/timezone";

/**
 * Reusable hook providing centralized access to Language, Currency,
 * Timezone, Theme, Date Format, and Number Format preferences across all components.
 */
export function usePreferences() {
    const dispatch = useDispatch();
    const preferences = useSelector((state) => state.preferences);
    const authUser = useSelector((state) => state.auth?.user);

    const language = preferences?.language || "en";
    const currency = preferences?.currency || "INR";
    const timezone = preferences?.timezone || "Asia/Kolkata";
    const theme = preferences?.theme || "system";
    const dateFormat = preferences?.dateFormat || DEFAULT_DATE_FORMAT;
    const numberFormat = preferences?.numberFormat || DEFAULT_NUMBER_FORMAT;
    const [translationTick, setTranslationTick] = useState(0);

    useEffect(() => {
        return subscribeTranslations(() => {
            setTranslationTick((v) => v + 1);
        });
    }, []);

    const translate = useCallback(
        (key, arg1, arg2) => {
            void translationTick;
            if (typeof arg1 === "string" && isLikelyLanguageCode(arg1)) {
                return t(key, arg1, arg2);
            }
            if (typeof arg1 === "object" && arg1 !== null && arg1.lang) {
                return t(key, arg1);
            }
            return t(key, language, arg1);
        },
        [language, translationTick]
    );

    const fmtDate = useCallback(
        (dateInput, options = {}) =>
            tzFormatDate(dateInput, timezone, language, { dateFormat, ...options }),
        [timezone, language, dateFormat]
    );

    const fmtDateTime = useCallback(
        (dateInput, options = {}) =>
            tzFormatDateTime(dateInput, timezone, { dateFormat, ...options }, language),
        [timezone, language, dateFormat]
    );

    const fmtTime = useCallback(
        (dateInput, options = {}) => tzFormatTime(dateInput, timezone, language, options),
        [timezone, language]
    );

    const fmtEventSchedule = useCallback(
        (event, showLocalBadge = true) =>
            tzFormatEventSchedule(event, timezone, language, showLocalBadge, dateFormat),
        [timezone, language, dateFormat]
    );

    const fmtNumber = useCallback(
        (value, options = {}) => utilFormatNumber(value, numberFormat, options),
        [numberFormat]
    );

    return {
        language,
        currency,
        timezone,
        theme,
        dateFormat,
        numberFormat,
        source: preferences?.source || "guest",
        hasConfirmedGuestPreferences: Boolean(preferences?.hasConfirmedGuestPreferences),
        isGuestModalOpen: Boolean(preferences?.isGuestModalOpen),
        guestModalMode: preferences?.guestModalMode || "detected",
        detectedPreferences: preferences?.detectedPreferences || {},
        saving: Boolean(preferences?.saving),
        isAuth: Boolean(authUser),

        t: translate,
        formatDate: fmtDate,
        formatDateTime: fmtDateTime,
        formatTime: fmtTime,
        formatEventSchedule: fmtEventSchedule,
        formatNumber: fmtNumber,

        setLanguage: useCallback((lang) => dispatch(setPreferences({ language: lang })), [dispatch]),
        setCurrency: useCallback((curr) => dispatch(setPreferences({ currency: curr })), [dispatch]),
        setTimezone: useCallback((tz) => dispatch(setPreferences({ timezone: tz })), [dispatch]),
        setTheme: useCallback((th) => dispatch(setPreferences({ theme: th })), [dispatch]),
        setDateFormat: useCallback((df) => dispatch(setPreferences({ dateFormat: df })), [dispatch]),
        setNumberFormat: useCallback((nf) => dispatch(setPreferences({ numberFormat: nf })), [dispatch]),

        savePreferences: useCallback((prefs) => dispatch(savePreferences(prefs)), [dispatch]),
        confirmGuest: useCallback((prefs) => dispatch(confirmGuestPreferences(prefs)), [dispatch]),
        openModal: useCallback((mode = "detected") => dispatch(openGuestModal(mode)), [dispatch]),
        closeModal: useCallback(() => dispatch(closeGuestModal()), [dispatch]),
    };
}

export default usePreferences;
