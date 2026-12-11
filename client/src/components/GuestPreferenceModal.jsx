import { useState, useEffect, useRef } from "react";
import { useDispatch } from "react-redux";
import Modal from "../ui/Modal";
import Dropdown from "./Dropdown";
import Tooltip from "../ui/Tooltip";
import {
    COMPREHENSIVE_LANGUAGES,
    COMPREHENSIVE_CURRENCIES,
    COMPREHENSIVE_TIMEZONES,
    COMPREHENSIVE_DATE_FORMATS,
    COMPREHENSIVE_NUMBER_FORMATS,
    DEFAULT_NUMBER_FORMAT,
} from "../utils/preferenceDatasets";
import { formatDateTimeInTimezone } from "../utils/timezone";
import { formatCurrencyPreview } from "../utils/currency";
import { usePreferences } from "../hooks/usePreferences";
import { savePreferences as savePreferencesThunk } from "../store/preferences/preferenceSlice";
import { loadLocaleBundle } from "../locales/index.js";
import {
    GlobeIcon,
    MoneyIcon,
    TimeIcon,
    CalendarOutlineIcon,
    CheckIcon,
    SunIcon,
    MoonIcon,
    SystemThemeIcon,
    ThemeIcon,
} from "./Icon";
import { applyTheme, resolveEffectiveTheme } from "../utils/theme";

function GuestPreferenceModalContent({
    isAuth,
    language,
    currency,
    timezone,
    theme,
    dateFormat,
    numberFormat,
    guestModalMode,
    detectedPreferences,
    confirmGuest,
    closeModal,
    t,
}) {
    const dispatch = useDispatch();
    const initialSavedTheme = theme || "system";
    const [mode, setMode] = useState(guestModalMode || "detected");
    const [selectedLanguage, setSelectedLanguage] = useState(language || detectedPreferences?.language || "en");
    const [selectedCurrency, setSelectedCurrency] = useState(currency || detectedPreferences?.currency || "INR");
    const [selectedTimezone, setSelectedTimezone] = useState(timezone || detectedPreferences?.timezone || "Asia/Kolkata");
    const [selectedDateFormat, setSelectedDateFormat] = useState(dateFormat || detectedPreferences?.dateFormat || "MMM D, YYYY");
    const [selectedNumberFormat, setSelectedNumberFormat] = useState(numberFormat || detectedPreferences?.numberFormat || DEFAULT_NUMBER_FORMAT);
    const [selectedTheme, setSelectedTheme] = useState(initialSavedTheme);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const isSavedRef = useRef(false);

    // Live preview of theme as draft changes
    useEffect(() => {
        applyTheme(selectedTheme);
    }, [selectedTheme]);

    // On unmount/close, if not explicitly saved, restore initial theme
    useEffect(() => {
        return () => {
            if (!isSavedRef.current) {
                applyTheme(initialSavedTheme);
            }
        };
    }, [initialSavedTheme]);

    // Load bundle dynamically when selectedLanguage changes
    useEffect(() => {
        if (selectedLanguage) {
            loadLocaleBundle(selectedLanguage);
        }
    }, [selectedLanguage]);

    const handleUseDetected = async () => {
        setSaving(true);
        setError("");
        isSavedRef.current = true;
        const payload = {
            language: detectedPreferences.language || "en",
            currency: detectedPreferences.currency || "INR",
            timezone: detectedPreferences.timezone || "Asia/Kolkata",
            dateFormat: detectedPreferences.dateFormat || "MMM D, YYYY",
            numberFormat: detectedPreferences.numberFormat || DEFAULT_NUMBER_FORMAT,
            theme: selectedTheme || "system",
        };
        try {
            if (isAuth) {
                await dispatch(savePreferencesThunk(payload)).unwrap();
            } else {
                confirmGuest(payload);
            }
            closeModal();
        } catch (err) {
            isSavedRef.current = false;
            setError(typeof err === "string" ? err : "Failed to apply preferences");
        } finally {
            setSaving(false);
        }
    };

    const handleSaveCustom = async () => {
        setSaving(true);
        setError("");
        isSavedRef.current = true;
        const payload = {
            language: selectedLanguage,
            currency: selectedCurrency,
            timezone: selectedTimezone,
            dateFormat: selectedDateFormat,
            numberFormat: selectedNumberFormat,
            theme: selectedTheme,
        };
        try {
            if (isAuth) {
                await dispatch(savePreferencesThunk(payload)).unwrap();
            } else {
                confirmGuest(payload);
            }
            closeModal();
        } catch (err) {
            isSavedRef.current = false;
            setError(typeof err === "string" ? err : "Failed to save preferences");
        } finally {
            setSaving(false);
        }
    };

    // Live preview values
    const langObj = COMPREHENSIVE_LANGUAGES.find((l) => l.value === selectedLanguage) || {
        label: selectedLanguage,
        nativeName: selectedLanguage,
    };
    const currObj = COMPREHENSIVE_CURRENCIES.find((c) => c.value === selectedCurrency) || {
        label: selectedCurrency,
        symbol: selectedCurrency,
    };
    const tzObj = COMPREHENSIVE_TIMEZONES.find((t) => t.value === selectedTimezone) || {
        label: selectedTimezone,
    };

    const previewLanguageSample = t("guest.popupTitle", selectedLanguage) || "Personalize Your Experience";

    const previewCurrencySample = formatCurrencyPreview(selectedCurrency, selectedLanguage, selectedNumberFormat);

    const previewTimeSample = formatDateTimeInTimezone(
        new Date(),
        selectedTimezone,
        {
            dateFormat: selectedDateFormat,
            hour: "numeric",
            minute: "2-digit",
            second: "2-digit",
        },
        selectedLanguage
    );

    return (
        <Modal
            isOpen={true}
            onClose={closeModal}
            closeOnOverlayClick={true}
            closeOnEscape={true}
            showCloseButton={true}
            maxWidth="max-w-lg"
            title={
                mode === "detected"
                    ? t("guest.popupTitle", selectedLanguage) || "Personalize Your Experience"
                    : t("guest.chooseCustom", selectedLanguage) || "Choose Your Preferences"
            }
            subtitle={
                mode === "detected"
                    ? t("guest.popupDesc", selectedLanguage) || "We detected likely preferences based on your browser and region."
                    : "Select your preferred language, display currency, timezone, and theme."
            }
        >
            <div className="space-y-6 py-2">
                {error && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 text-xs rounded-lg font-medium">
                        {error}
                    </div>
                )}

                {mode === "detected" ? (
                    /* ---------- DETECTED MODE ---------- */
                    <div className="space-y-4">
                        <div className="bg-purple-50/70 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/50 rounded-xl p-4 sm:p-5 space-y-3.5">
                            <h4 className="text-xs font-semibold text-purple-900 dark:text-purple-200 uppercase tracking-wider">
                                {t("guest.detectedTitle", selectedLanguage) || "We detected:"}
                            </h4>

                            <div className="flex items-center justify-between py-2 border-b border-purple-100/80 dark:border-purple-900/40">
                                <div className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                                    <GlobeIcon className="text-purple-600 dark:text-purple-400" size={18} />
                                    <span className="text-sm font-medium">{t("settings.language", selectedLanguage) || "Language"}</span>
                                </div>
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 px-3 py-1 rounded-md border border-purple-200/60 dark:border-purple-800/60 shadow-2xs">
                                    {langObj?.nativeName ? `${langObj.nativeName} (${langObj.label})` : langObj?.label || detectedPreferences.language}
                                </span>
                            </div>

                            <div className="flex items-center justify-between py-2 border-b border-purple-100/80 dark:border-purple-900/40">
                                <div className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                                    <MoneyIcon className="text-purple-600 dark:text-purple-400" size={18} />
                                    <span className="text-sm font-medium">{t("settings.currency", selectedLanguage) || "Currency"}</span>
                                </div>
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 px-3 py-1 rounded-md border border-purple-200/60 dark:border-purple-800/60 shadow-2xs">
                                    {currObj?.label || detectedPreferences.currency}
                                </span>
                            </div>

                            <div className="flex items-center justify-between py-2 border-b border-purple-100/80 dark:border-purple-900/40">
                                <div className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                                    <TimeIcon className="text-purple-600 dark:text-purple-400" size={18} />
                                    <span className="text-sm font-medium">{t("settings.timezone", selectedLanguage) || "Timezone"}</span>
                                </div>
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 px-3 py-1 rounded-md border border-purple-200/60 dark:border-purple-800/60 shadow-2xs truncate max-w-[200px]">
                                    {tzObj?.label || detectedPreferences.timezone}
                                </span>
                            </div>

                            <div className="flex items-center justify-between py-2 border-b border-purple-100/80 dark:border-purple-900/40">
                                <div className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                                    <CalendarOutlineIcon className="text-purple-600 dark:text-purple-400" size={18} />
                                    <span className="text-sm font-medium">Date Format</span>
                                </div>
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 px-3 py-1 rounded-md border border-purple-200/60 dark:border-purple-800/60 shadow-2xs">
                                    {detectedPreferences.dateFormat || "MMM D, YYYY"}
                                </span>
                            </div>

                            <div className="flex items-center justify-between py-2">
                                <div className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300">
                                    <ThemeIcon className="text-purple-600 dark:text-purple-400" size={18} />
                                    <span className="text-sm font-medium">{t("settings.theme", selectedLanguage) || "Theme"}</span>
                                </div>
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-800 px-3 py-1 rounded-md border border-purple-200/60 dark:border-purple-800/60 shadow-2xs">
                                    System (Auto)
                                </span>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-col sm:flex-row gap-3 pt-2">
                            <button
                                type="button"
                                disabled={saving}
                                onClick={handleUseDetected}
                                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-medium text-sm shadow-sm transition-all cursor-pointer disabled:opacity-50"
                            >
                                <CheckIcon size={16} />
                                {saving ? "Saving..." : (t("guest.useDetected", selectedLanguage) || "Use These Preferences")}
                            </button>

                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => setMode("custom")}
                                className="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200 font-medium text-sm transition-colors cursor-pointer disabled:opacity-50"
                            >
                                {t("guest.chooseCustom", selectedLanguage) || "Choose My Preferences"}
                            </button>
                        </div>
                    </div>
                ) : (
                    /* ---------- CUSTOM SELECTION MODE ---------- */
                    <div className="space-y-4">
                        {/* Language Selection */}
                        <div>
                            <label htmlFor="guest-pref-language" className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1.5">
                                {t("settings.language", selectedLanguage) || "Language"}
                            </label>
                            <Dropdown
                                id="guest-pref-language"
                                value={selectedLanguage}
                                options={COMPREHENSIVE_LANGUAGES}
                                onChange={(val) => setSelectedLanguage(val)}
                                searchable={true}
                                searchPlaceholder="Search language..."
                                width="w-full"
                                variant="form"
                            />
                        </div>

                        {/* Currency Selection */}
                        <div>
                            <label htmlFor="guest-pref-currency" className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1.5">
                                {t("settings.currency", selectedLanguage) || "Display Currency"}
                            </label>
                            <Dropdown
                                id="guest-pref-currency"
                                value={selectedCurrency}
                                options={COMPREHENSIVE_CURRENCIES}
                                onChange={(val) => setSelectedCurrency(val)}
                                searchable={true}
                                searchPlaceholder="Search currency code or name..."
                                width="w-full"
                                variant="form"
                            />
                        </div>

                        {/* Timezone Selection */}
                        <div>
                            <label htmlFor="guest-pref-timezone" className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1.5">
                                {t("settings.timezone", selectedLanguage) || "Display Timezone"}
                            </label>
                            <Dropdown
                                id="guest-pref-timezone"
                                value={selectedTimezone}
                                options={COMPREHENSIVE_TIMEZONES}
                                onChange={(val) => setSelectedTimezone(val)}
                                searchable={true}
                                searchPlaceholder="Search city, country, or timezone..."
                                width="w-full"
                                variant="form"
                            />
                        </div>

                        {/* Date Format & Number Format Selection */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="guest-pref-date-format" className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1.5">
                                    Date Format
                                </label>
                                <Dropdown
                                    id="guest-pref-date-format"
                                    value={selectedDateFormat}
                                    options={COMPREHENSIVE_DATE_FORMATS}
                                    onChange={(val) => setSelectedDateFormat(val)}
                                    searchable={false}
                                    width="w-full"
                                    variant="form"
                                />
                            </div>
                            <div>
                                <label htmlFor="guest-pref-number-format" className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1.5">
                                    Number Format
                                </label>
                                <Dropdown
                                    id="guest-pref-number-format"
                                    value={selectedNumberFormat}
                                    options={COMPREHENSIVE_NUMBER_FORMATS}
                                    onChange={(val) => setSelectedNumberFormat(val)}
                                    searchable={false}
                                    width="w-full"
                                    variant="form"
                                />
                            </div>
                        </div>

                        {/* Theme Selection */}
                        <div>
                            <span id="guest-pref-theme-label" className="block text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1.5">
                                {t("settings.theme", selectedLanguage) || "Appearance Theme"}
                            </span>
                            <div role="group" aria-labelledby="guest-pref-theme-label" className="grid grid-cols-3 gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                                {[
                                    { value: "light", label: "Light", icon: SunIcon },
                                    { value: "dark", label: "Dark", icon: MoonIcon },
                                    { value: "system", label: "System", icon: SystemThemeIcon }
                                ].map((item) => {
                                    const IconComp = item.icon;
                                    const isSelected = selectedTheme === item.value;
                                    return (
                                        <button
                                            key={item.value}
                                            type="button"
                                            aria-pressed={isSelected}
                                            onClick={() => setSelectedTheme(item.value)}
                                            className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-all cursor-pointer ${
                                                isSelected
                                                    ? "bg-white dark:bg-gray-700 text-purple-600 dark:text-purple-300 shadow-sm border border-purple-200 dark:border-purple-600/40"
                                                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                                            }`}
                                        >
                                            <IconComp size={15} />
                                            <span>{item.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Comprehensive Dynamic Live Previews */}
                        <div className="bg-purple-50/50 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/50 rounded-xl p-4 space-y-2.5 text-xs text-gray-700 dark:text-gray-300">
                            <div className="flex items-center justify-between font-semibold text-purple-900 dark:text-purple-200 border-b border-purple-100/80 dark:border-purple-900/40 pb-1.5">
                                <span className="uppercase tracking-wider text-[11px]">Live Preview</span>
                                <span className="text-[10px] bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-300 px-2 py-0.5 rounded-full font-medium">Real-time</span>
                            </div>

                            <div className="flex justify-between items-center py-1">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                                    <GlobeIcon size={14} className="text-purple-600 dark:text-purple-400" />
                                    {t("settings.language", selectedLanguage) || "Language"}:
                                </span>
                                <Tooltip content={previewLanguageSample} variant="default" placement="top">
                                    <span className="font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[220px]">
                                        {langObj.nativeName || langObj.label} — "{previewLanguageSample}"
                                    </span>
                                </Tooltip>
                            </div>

                            <div className="flex justify-between items-center py-1">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                                    <MoneyIcon size={14} className="text-purple-600 dark:text-purple-400" />
                                    {t("settings.previewCurrency", selectedLanguage) || "Sample Price"}:
                                </span>
                                <span className={`font-semibold ${previewCurrencySample === null ? "text-amber-600 dark:text-amber-400 text-xs italic" : "text-gray-900 dark:text-gray-100"}`}>
                                    {previewCurrencySample === null
                                        ? "Rate unavailable — select a common currency"
                                        : previewCurrencySample}
                                </span>
                            </div>

                            <div className="flex justify-between items-center py-1">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                                    <TimeIcon size={14} className="text-purple-600 dark:text-purple-400" />
                                    {t("settings.previewTime", selectedLanguage) || "Current Date & Time"}:
                                </span>
                                <Tooltip content={previewTimeSample} variant="default" placement="top">
                                    <span className="font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[220px]">
                                        {previewTimeSample}
                                    </span>
                                </Tooltip>
                            </div>

                            <div className="flex justify-between items-center py-1">
                                <span className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                                    <ThemeIcon size={14} className="text-purple-600 dark:text-purple-400" />
                                    {t("settings.theme", selectedLanguage) || "Theme"}:
                                </span>
                                <span className="font-semibold text-gray-900 dark:text-gray-100 capitalize">
                                    {selectedTheme} {selectedTheme === "system" ? `(${resolveEffectiveTheme("system")})` : ""}
                                </span>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-col sm:flex-row gap-3 pt-2">
                            <button
                                type="button"
                                disabled={saving}
                                onClick={handleSaveCustom}
                                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-medium text-sm shadow-sm transition-all cursor-pointer disabled:opacity-50"
                            >
                                <CheckIcon size={16} />
                                {saving ? "Saving..." : (t("guest.saveAndApply", selectedLanguage) || "Save & Apply Preferences")}
                            </button>

                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => setMode("detected")}
                                className="px-4 py-2.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200 font-medium text-sm transition-colors cursor-pointer disabled:opacity-50"
                            >
                                {t("guest.backToDetected", selectedLanguage) || "Back to Detected"}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}

export default function GuestPreferenceModal() {
    const preferences = usePreferences();

    if (!preferences.isGuestModalOpen) return null;

    return (
        <GuestPreferenceModalContent
            key={preferences.isGuestModalOpen ? "open" : "closed"}
            {...preferences}
        />
    );
}
