import { useEffect, useState } from "react";
import SaveButton from "../../ui/SaveButton";
import { DatePicker, Input, Select } from "../../ui";
import OrganizerVenuesManager from "../../components/events/OrganizerVenuesManager";
import axios from "../../api/axios";

/**
 * OrganizationSection (Organizer Only)
 *
 * Editable:
 * - personalInfo.dateOfBirth
 * - businessInfo (businessName, businessType, address, phone, email, website)
 * - multiple saved venues (via OrganizerVenuesManager)
 * - payoutPreferences
 */
export default function OrganizationSection({
    organizerProfile = {},
    onChange,
    onSave,
    saving = false,
}) {
    const personalInfo = organizerProfile.personalInfo || {};
    const businessInfo = organizerProfile.businessInfo || {};
    const [payout, setPayout] = useState({
        primaryMethod: organizerProfile.payoutPreferences?.primaryMethod || "bank",
        payoutSchedule: organizerProfile.payoutPreferences?.payoutSchedule || "after_event",
        duringEventAdvancePercent: organizerProfile.payoutPreferences?.duringEventAdvancePercent || 50,
        bank: {
            accountHolder: organizerProfile.payoutPreferences?.bank?.accountHolder || "",
            bankName: organizerProfile.payoutPreferences?.bank?.bankName || "",
            accountNumber: organizerProfile.payoutPreferences?.bank?.accountNumber || "",
            ifsc: organizerProfile.payoutPreferences?.bank?.ifsc || "",
        },
        upi: {
            vpa: organizerProfile.payoutPreferences?.upi?.vpa || "",
            accountHolder: organizerProfile.payoutPreferences?.upi?.accountHolder || "",
        },
    });
    const [savingPayout, setSavingPayout] = useState(false);
    const [payoutMsg, setPayoutMsg] = useState("");

    useEffect(() => {
        axios
            .get("/users/organizer/payout")
            .then((res) => {
                const p = res.data?.data?.payout;
                if (p) {
                    setPayout((prev) => ({
                        ...prev,
                        primaryMethod: p.primaryMethod || prev.primaryMethod,
                        payoutSchedule: p.payoutSchedule || prev.payoutSchedule,
                        duringEventAdvancePercent: p.duringEventAdvancePercent || prev.duringEventAdvancePercent,
                        bank: { ...prev.bank, ...(p.bank || {}) },
                        upi: { ...prev.upi, ...(p.upi || {}) },
                    }));
                }
            })
            .catch(() => {});
    }, []);

    const handleSavePayout = async () => {
        setSavingPayout(true);
        setPayoutMsg("");
        try {
            await axios.put("/users/organizer/payout", payout);
            setPayoutMsg("Payout preferences saved.");
            setTimeout(() => setPayoutMsg(""), 3500);
        } catch {
            setPayoutMsg("Failed to save payout preferences.");
        } finally {
            setSavingPayout(false);
        }
    };
    
    const updateOrganizerProfile = (section, field, value) => {
        onChange?.({
            ...organizerProfile,
            [section]: {
                ...organizerProfile?.[section],
                [field]: value,
            },
        });
    };

    return (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
            {/* Header */}
            <div className="mb-6">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                    Organization Details
                </h2>
                <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                    Manage your organizer and business information.
                </p>
            </div>

            <div className="space-y-10">
                {/* Personal Info */}
                <div className="space-y-6">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Personal Information
                    </h3>

                    <div className="max-w-sm">
                        <DatePicker
                            label="Date of Birth"
                            labelClassName="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
                            variant="settings"
                            placeholder="Select date of birth"
                            max={new Date().toISOString().split("T")[0]}
                            value={
                                personalInfo.dateOfBirth
                                    ? personalInfo.dateOfBirth.split("T")[0]
                                    : ""
                            }
                            onChange={(val) =>
                                updateOrganizerProfile(
                                    "personalInfo",
                                    "dateOfBirth",
                                    val
                                )
                            }
                        />
                    </div>
                </div>

                {/* Business Info */}
                <div className="space-y-6">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        Business Information
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                            label="Business Name"
                            value={businessInfo.businessName || ""}
                            onChange={(val) =>
                                updateOrganizerProfile(
                                    "businessInfo",
                                    "businessName",
                                    val
                                )
                            }
                        />

                        <Input
                            label="Business Type"
                            value={businessInfo.businessType || ""}
                            onChange={(val) =>
                                updateOrganizerProfile(
                                    "businessInfo",
                                    "businessType",
                                    val
                                )
                            }
                        />
                    </div>

                    <Input
                        label="Business Address"
                        value={businessInfo.address || ""}
                        onChange={(val) =>
                            updateOrganizerProfile(
                                "businessInfo",
                                "address",
                                val
                            )
                        }
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <Input
                            label="Business Phone"
                            type="tel"
                            value={businessInfo.phone || ""}
                            onChange={(val) =>
                                updateOrganizerProfile(
                                    "businessInfo",
                                    "phone",
                                    val
                                )
                            }
                        />

                        <Input
                            label="Business Email"
                            type="email"
                            value={businessInfo.email || ""}
                            onChange={(val) =>
                                updateOrganizerProfile(
                                    "businessInfo",
                                    "email",
                                    val
                                )
                            }
                        />

                        <Input
                            label="Website"
                            type="url"
                            value={businessInfo.website || ""}
                            onChange={(val) =>
                                updateOrganizerProfile(
                                    "businessInfo",
                                    "website",
                                    val
                                )
                            }
                        />
                    </div>
                </div>

                {/* Multiple Venues Management */}
                <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                    <OrganizerVenuesManager />
                </div>

                {/* Save */}
                <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
                    <SaveButton onClick={onSave} loading={saving}>
                        Save Organization Details
                    </SaveButton>
                </div>

                {/* Payout & Settlement Preferences */}
                <div className="space-y-6 pt-6 border-t border-gray-200 dark:border-gray-700">
                    <div>
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                            Payout &amp; Settlement Preferences
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            Configure your default bank/UPI account and release timing for ticket sales proceeds.
                        </p>
                    </div>

                    {payoutMsg && (
                        <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-medium text-teal-800 dark:text-teal-200">
                            {payoutMsg}
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Select
                            label="Default Transfer Method"
                            value={payout.primaryMethod}
                            onChange={(val) => setPayout((p) => ({ ...p, primaryMethod: val }))}
                            options={[
                                { label: "Bank Transfer (NEFT / IMPS)", value: "bank" },
                                { label: "UPI Transfer (Instant)", value: "upi" },
                            ]}
                            variant="form"
                        />
                        <Select
                            label="Settlement Release Timing"
                            value={payout.payoutSchedule}
                            onChange={(val) => setPayout((p) => ({ ...p, payoutSchedule: val }))}
                            options={[
                                { label: "Immediate After Event Completion", value: "after_event" },
                                { label: "During Event (Staff & Operations Advance)", value: "during_event" },
                                { label: "Per Booking (Linked Account)", value: "per_booking" },
                            ]}
                            variant="form"
                        />
                    </div>

                    {payout.payoutSchedule === "during_event" && (
                        <div className="max-w-xs">
                            <Input
                                label="During-Event Advance (%)"
                                type="number"
                                min={10}
                                max={90}
                                value={payout.duringEventAdvancePercent}
                                onChange={(val) => setPayout((p) => ({ ...p, duringEventAdvancePercent: Number(val) || 50 }))}
                            />
                        </div>
                    )}

                    {payout.primaryMethod === "bank" ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Input
                                label="Account Holder Name"
                                value={payout.bank.accountHolder}
                                onChange={(val) => setPayout((p) => ({ ...p, bank: { ...p.bank, accountHolder: val } }))}
                            />
                            <Input
                                label="Bank Name"
                                value={payout.bank.bankName}
                                onChange={(val) => setPayout((p) => ({ ...p, bank: { ...p.bank, bankName: val } }))}
                            />
                            <Input
                                label="Account Number"
                                value={payout.bank.accountNumber}
                                onChange={(val) => setPayout((p) => ({ ...p, bank: { ...p.bank, accountNumber: val } }))}
                            />
                            <Input
                                label="IFSC Code"
                                value={payout.bank.ifsc}
                                onChange={(val) => setPayout((p) => ({ ...p, bank: { ...p.bank, ifsc: val } }))}
                            />
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Input
                                label="UPI VPA ID"
                                value={payout.upi.vpa}
                                onChange={(val) => setPayout((p) => ({ ...p, upi: { ...p.upi, vpa: val } }))}
                            />
                            <Input
                                label="Account Holder Name"
                                value={payout.upi.accountHolder}
                                onChange={(val) => setPayout((p) => ({ ...p, upi: { ...p.upi, accountHolder: val } }))}
                            />
                        </div>
                    )}

                    <div className="flex justify-end">
                        <SaveButton onClick={handleSavePayout} loading={savingPayout}>
                            Save Payout Preferences
                        </SaveButton>
                    </div>
                </div>
            </div>
        </div>
    );
}