import Dropdown from "../../components/Dropdown";
import { Input } from "../../ui";
import SaveButton from "../../ui/SaveButton";
import {
    COMPREHENSIVE_LANGUAGES,
    COMPREHENSIVE_CURRENCIES,
    COMPREHENSIVE_TIMEZONES,
    COMPREHENSIVE_DATE_FORMATS,
    COMPREHENSIVE_NUMBER_FORMATS,
    DEFAULT_NUMBER_FORMAT,
} from "../../utils/preferenceDatasets";
import { formatNumber, formatCurrencyPreview } from "../../utils/currency";
import { formatDate as formatTzDate } from "../../utils/timezone";
import { SunIcon, MoonIcon, SystemThemeIcon } from "../../components/Icon";

/**
 * AccountSection
 *
 * Editable:
 * - userId
 * - preferences.language
 * - preferences.currency
 * - preferences.timezone
 * - preferences.dateFormat
 * - preferences.numberFormat
 * - preferences.theme
 *
 * Read-only:
 * - email
 * - role
 */
export default function AccountSection({
    userId = "",
    email = "",
    role = "",
    preferences = {},
    onUserIdChange,
    onPreferencesChange,
    userIdStatus = "idle",
    userIdError = "",
    onSave,
    saving = false,
}) {
    const safePreferences = {
        language: preferences.language || "en",
        currency: preferences.currency || "INR",
        timezone: preferences.timezone || "Asia/Kolkata",
        dateFormat: preferences.dateFormat || "MMM D, YYYY",
        numberFormat: preferences.numberFormat || DEFAULT_NUMBER_FORMAT,
        theme: preferences.theme || "system",
    };

    const previewDate = formatTzDate(new Date(), safePreferences.timezone, safePreferences.language, {
        dateFormat: safePreferences.dateFormat,
    });
    const previewNumber = formatNumber(123456.78, safePreferences.numberFormat, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    const previewPrice = formatCurrencyPreview(
        safePreferences.currency,
        safePreferences.language,
        safePreferences.numberFormat
    );

    const updatePreference = (field, value) => {
        onPreferencesChange?.({
            ...safePreferences,
            [field]: value,
        });
    };

    const isSaveDisabled =
        saving ||
        userIdStatus === "checking" ||
        userIdStatus === "taken" ||
        userIdStatus === "invalid";

    const userIdBadge =
        userIdStatus !== "idle" ? (
            <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                    userIdStatus === "available"
                        ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800"
                        : userIdStatus === "taken"
                        ? "text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800"
                        : userIdStatus === "invalid"
                        ? "text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800"
                        : "text-gray-500 dark:text-gray-400"
                }`}
            >
                {userIdStatus === "checking" && "Checking..."}
                {userIdStatus === "available" && "✓ Available"}
                {userIdStatus === "taken" && "✗ Taken"}
                {userIdStatus === "invalid" && "✗ Invalid"}
            </span>
        ) : null;

    const userIdFieldError =
        userIdStatus === "invalid"
            ? userIdError
            : userIdStatus === "taken"
            ? userIdError || "This user ID is already taken. Please choose another."
            : "";

    return (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 transition-colors">
            {/* Header */}
            <div className="mb-6">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                    Account Settings
                </h2>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                    Manage your account identity and preferences.
                </p>
            </div>

            <div className="space-y-10">
                {/* Identity */}
                <div className="space-y-6">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Identity
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                            label="User ID"
                            name="userId"
                            type="text"
                            value={userId}
                            onChange={(val) => onUserIdChange?.(val)}
                            rightElement={userIdBadge}
                            error={userIdFieldError}
                            helperText={!userIdFieldError ? "This will be your public identifier." : ""}
                            inputClassName={`pr-28 ${
                                userIdStatus === "available"
                                    ? "border-emerald-500 focus:border-emerald-500 focus:ring-emerald-100 dark:focus:ring-emerald-900/40"
                                    : userIdStatus === "invalid"
                                    ? "border-amber-400 focus:border-amber-500 focus:ring-amber-100 dark:focus:ring-amber-900/40"
                                    : ""
                            }`}
                        />

                        <Input
                            label="Email address"
                            name="email"
                            type="email"
                            value={email}
                            disabled
                        />
                    </div>

                    <div className="max-w-sm">
                        <Input
                            label="Role"
                            name="role"
                            type="text"
                            value={role}
                            disabled
                            inputClassName="capitalize"
                        />
                    </div>
                </div>

                {/* Preferences */}
                <div className="space-y-6">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Preferences
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <label htmlFor="account-language" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                Language
                            </label>
                            <Dropdown
                                id="account-language"
                                value={safePreferences.language}
                                onChange={(v) => updatePreference("language", v)}
                                options={COMPREHENSIVE_LANGUAGES}
                                width="w-full"
                                searchable={true}
                                searchPlaceholder="Search language..."
                                variant="form"
                            />
                        </div>

                        <div>
                            <label htmlFor="account-currency" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                Currency
                            </label>
                            <Dropdown
                                id="account-currency"
                                value={safePreferences.currency}
                                onChange={(v) => updatePreference("currency", v)}
                                options={COMPREHENSIVE_CURRENCIES}
                                width="w-full"
                                searchable={true}
                                searchPlaceholder="Search currency..."
                                variant="form"
                            />
                        </div>

                        <div>
                            <label htmlFor="account-timezone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                Timezone
                            </label>
                            <Dropdown
                                id="account-timezone"
                                value={safePreferences.timezone}
                                onChange={(v) => updatePreference("timezone", v)}
                                options={COMPREHENSIVE_TIMEZONES}
                                width="w-full"
                                searchable={true}
                                searchPlaceholder="Search timezone..."
                                variant="form"
                            />
                        </div>

                        <div>
                            <label htmlFor="account-date-format" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                Date Format
                            </label>
                            <Dropdown
                                id="account-date-format"
                                value={safePreferences.dateFormat}
                                onChange={(v) => updatePreference("dateFormat", v)}
                                options={COMPREHENSIVE_DATE_FORMATS}
                                width="w-full"
                                searchable={false}
                                variant="form"
                            />
                        </div>

                        <div>
                            <label htmlFor="account-number-format" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                Number Format
                            </label>
                            <Dropdown
                                id="account-number-format"
                                value={safePreferences.numberFormat}
                                onChange={(v) => updatePreference("numberFormat", v)}
                                options={COMPREHENSIVE_NUMBER_FORMATS}
                                width="w-full"
                                searchable={false}
                                variant="form"
                            />
                        </div>
                    </div>

                    {/* Live Formatting Preview */}
                    <div className="rounded-lg border border-purple-100 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/30 p-3.5 text-xs text-gray-700 dark:text-gray-300 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <span className="block text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                Date Preview
                            </span>
                            <span className="font-semibold text-gray-900 dark:text-gray-100">
                                {previewDate}
                            </span>
                        </div>
                        <div>
                            <span className="block text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                Number Preview
                            </span>
                            <span className="font-semibold text-gray-900 dark:text-gray-100">
                                {previewNumber}
                            </span>
                        </div>
                        <div>
                            <span className="block text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                Currency Preview
                            </span>
                            <span className="font-semibold text-gray-900 dark:text-gray-100">
                                {previewPrice || safePreferences.currency}
                            </span>
                        </div>
                    </div>

                    {/* Theme Preference */}
                    <div>
                        <span id="account-theme-label" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Application Theme
                        </span>
                        <div role="group" aria-labelledby="account-theme-label" className="grid grid-cols-3 gap-3 max-w-md">
                            {[
                                { value: "light", label: "Light", icon: SunIcon },
                                { value: "dark", label: "Dark", icon: MoonIcon },
                                { value: "system", label: "System", icon: SystemThemeIcon },
                            ].map((item) => (
                                <button
                                    key={item.value}
                                    type="button"
                                    aria-pressed={safePreferences.theme === item.value}
                                    onClick={() => updatePreference("theme", item.value)}
                                    className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-all cursor-pointer ${
                                        safePreferences.theme === item.value
                                            ? "bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-700 dark:text-purple-300 shadow-xs ring-1 ring-purple-500"
                                            : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                                    }`}
                                >
                                    <item.icon size={16} />
                                    <span>{item.label}</span>
                                </button>
                            ))}
                        </div>
                        <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                            {safePreferences.theme === "system"
                                ? "System theme automatically matches your operating system and browser preferences."
                                : `${safePreferences.theme.charAt(0).toUpperCase() + safePreferences.theme.slice(1)} theme is actively selected.`}
                        </p>
                    </div>
                </div>

                {/* Save */}
                <div className="flex justify-end pt-4">
                    <SaveButton onClick={onSave} loading={saving} disabled={isSaveDisabled}>
                        Save Account Settings
                    </SaveButton>
                </div>
            </div>
        </div>
    );
}
