// src/sections/UserSettings/ProfileSection.jsx
import SaveButton from "../../ui/SaveButton";
import AvatarUpload from "../../ui/AvatarUpload";
import { Input, Textarea, DatePicker } from "../../ui";

export default function ProfileSection({
    user = {},
    onChange,
    onSave,
    onAvatarUpload,
    onReuseAvatar,
    onDeleteAvatarVersion,
    saving = false,
}) {
    const updateField = (field, value) => {
        onChange?.({
            ...user,
            [field]: value,
        });
    };

    const updateAddress = (field, value) => {
        onChange?.({
            ...user,
            address: {
                ...(user.address || {}),
                [field]: value,
            },
        });
    };

    const address = user.address || {};
    const avatarHistory = Array.isArray(user.avatarHistory) ? user.avatarHistory : [];
    const maxDob = new Date().toISOString().split("T")[0];

    return (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
            {/* Header */}
            <h2 className="text-xl font-semibold mb-6 text-gray-900 dark:text-gray-100">
                Profile Information
            </h2>

            <div className="mb-8 space-y-4">
                <AvatarUpload value={user.avatar} onChange={onAvatarUpload} disabled={saving} />

                {avatarHistory.length > 0 && (
                    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 p-3.5">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                                Avatar Version History ({avatarHistory.length})
                            </h3>
                            <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                Duplicate uploads automatically reuse existing versions
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            {avatarHistory.map((item, idx) => {
                                const isCurrent = item.url && item.url === user.avatar;
                                return (
                                    <div
                                        key={item._id || `${item.url}-${idx}`}
                                        className={`flex items-center gap-2 rounded-lg border p-1.5 pr-2.5 bg-white dark:bg-gray-800 ${
                                            isCurrent
                                                ? "border-purple-500 ring-1 ring-purple-500/40"
                                                : "border-gray-200 dark:border-gray-700"
                                        }`}
                                    >
                                        <img
                                            src={item.url}
                                            alt={`Avatar version ${idx + 1}`}
                                            className="h-9 w-9 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                                        />
                                        <div className="flex flex-col gap-0.5">
                                            {isCurrent ? (
                                                <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-300">
                                                    Active
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={saving}
                                                    onClick={() =>
                                                        onReuseAvatar
                                                            ? onReuseAvatar(item)
                                                            : updateField("avatar", item.url)
                                                    }
                                                    className="text-left text-[11px] font-medium text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                                                >
                                                    Use again
                                                </button>
                                            )}
                                            {onDeleteAvatarVersion && item._id && (
                                                <button
                                                    type="button"
                                                    disabled={saving}
                                                    onClick={() => onDeleteAvatarVersion(item._id)}
                                                    className="text-left text-[10px] text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                                                >
                                                    Remove
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Form */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <Input
                    label="First Name *"
                    value={user.firstName || ""}
                    onChange={(val) => updateField("firstName", val)}
                    required
                />

                <Input
                    label="Middle Name"
                    value={user.middleName || ""}
                    onChange={(val) => updateField("middleName", val)}
                />

                <Input
                    label="Last Name *"
                    value={user.lastName || ""}
                    onChange={(val) => updateField("lastName", val)}
                    required
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <Input
                    label="Phone Number"
                    type="tel"
                    value={user.phone || ""}
                    onChange={(val) => updateField("phone", val)}
                    placeholder="+1 555-0199"
                />

                <Input
                    label="Website / Portfolio"
                    type="url"
                    value={user.website || ""}
                    onChange={(val) => updateField("website", val)}
                    placeholder="https://example.com"
                />

                <div className="md:col-span-2">
                    <DatePicker
                        label="Date of Birth"
                        value={user.dateOfBirth || ""}
                        onChange={(val) => updateField("dateOfBirth", val)}
                        max={maxDob}
                        placeholder="Select your date of birth"
                    />
                </div>

                <div className="md:col-span-2">
                    <Textarea
                        label="Personal Bio"
                        rows={3}
                        value={user.bio || ""}
                        onChange={(val) => updateField("bio", val)}
                        placeholder="Tell us something about yourself..."
                    />
                </div>
            </div>

            {/* Address */}
            <div className="border-t border-gray-200 dark:border-gray-700 pt-6 mb-6">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-4">Address Details</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                        <Input
                            label="Street Address"
                            value={address.street || ""}
                            onChange={(val) => updateAddress("street", val)}
                            placeholder="123 Main Street"
                        />
                    </div>
                    <Input
                        label="City"
                        value={address.city || ""}
                        onChange={(val) => updateAddress("city", val)}
                        placeholder="City"
                    />
                    <Input
                        label="State / Province"
                        value={address.state || ""}
                        onChange={(val) => updateAddress("state", val)}
                        placeholder="State"
                    />
                    <Input
                        label="Postal Code"
                        value={address.zipCode || ""}
                        onChange={(val) => updateAddress("zipCode", val)}
                        placeholder="ZIP / Postal Code"
                    />
                    <Input
                        label="Country"
                        value={address.country || ""}
                        onChange={(val) => updateAddress("country", val)}
                        placeholder="Country"
                    />
                </div>
            </div>

            {/* Save */}
            <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
                <SaveButton onClick={onSave} loading={saving}>
                    Save Profile Details
                </SaveButton>
            </div>
        </div>
    );
}
