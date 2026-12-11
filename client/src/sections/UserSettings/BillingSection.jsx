import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import SaveButton from "../../ui/SaveButton";
import { Form, Input, Select, ConfirmDialog, Modal, Checkbox } from "../../ui";
import {
    fetchSavedAddresses,
    addSavedAddress,
    setDefaultSavedAddress,
    removeSavedAddress,
} from "../../store/user/userSlice";

const ADDRESS_LABEL_OPTIONS = [
    { label: "Main", value: "Main" },
    { label: "Home", value: "Home" },
    { label: "Office", value: "Office" },
    { label: "Work", value: "Work" },
    { label: "Billing", value: "Billing" },
    { label: "Other (Custom)", value: "Other" },
];

function validatePostalCodeClient(zip, country = "") {
    const code = String(zip || "").trim();
    if (!code) return "Postal / ZIP code is required.";
    const c = String(country || "").trim().toLowerCase();
    if (c === "in" || c === "ind" || c === "india") {
        return /^\d{6}$/.test(code) ? "" : "Indian PIN code must be 6 digits (e.g. 400001).";
    }
    if (c === "us" || c === "usa" || c === "united states") {
        return /^\d{5}(-\d{4})?$/.test(code) ? "" : "US ZIP code must be 5 digits or ZIP+4 (e.g. 10001).";
    }
    if (c === "uk" || c === "gb" || c === "united kingdom") {
        return /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s?\d[A-Za-z]{2}$/.test(code)
            ? ""
            : "UK postcode format is invalid (e.g. SW1A 1AA).";
    }
    if (c === "ca" || c === "can" || c === "canada") {
        return /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/.test(code)
            ? ""
            : "Canadian postal code format is invalid (e.g. K1A 0B1).";
    }
    return /^[A-Za-z0-9][A-Za-z0-9\s-]{2,10}[A-Za-z0-9]$/.test(code)
        ? ""
        : "Postal / ZIP code must be 4-12 alphanumeric characters.";
}

export default function BillingSection({
    user,
    billing = {},
    onChange,
    onSave,
    saving = false,
}) {
    const dispatch = useDispatch();

    // Saved Addresses state
    const [savedAddresses, setSavedAddresses] = useState(user?.settings?.addresses || []);
    const [loadingAddresses, setLoadingAddresses] = useState(false);
    const [showAddressModal, setShowAddressModal] = useState(false);
    const [addressToDelete, setAddressToDelete] = useState(null);
    const [newAddress, setNewAddress] = useState({
        label: "Main",
        customLabel: "",
        street: "",
        city: "",
        state: "",
        zipCode: "",
        country: "",
        isDefault: false,
    });

    const [actionLoading, setActionLoading] = useState(false);
    const [localSaving, setLocalSaving] = useState(false);
    const [billingFeedback, setBillingFeedback] = useState("");
    const [billingError, setBillingError] = useState("");
    const [zipVerificationError, setZipVerificationError] = useState("");
    const [addressZipError, setAddressZipError] = useState("");
    const fallbackAddressesRef = useRef(user?.settings?.addresses);
    useEffect(() => {
        fallbackAddressesRef.current = user?.settings?.addresses;
    }, [user?.settings?.addresses]);

    const handleSaveBilling = async () => {
        setBillingFeedback("");
        setBillingError("");
        setZipVerificationError("");
        if (billing.zip && String(billing.zip).trim()) {
            const zipErr = validatePostalCodeClient(billing.zip, billing.country);
            if (zipErr) {
                setZipVerificationError(zipErr);
                setBillingError(zipErr);
                return;
            }
        }
        setLocalSaving(true);
        try {
            if (onSave) {
                await onSave();
            }
            setBillingFeedback("Billing information saved successfully.");
            setTimeout(() => setBillingFeedback(""), 4000);
        } catch (err) {
            setBillingError(typeof err === "string" ? err : "Failed to save billing information");
        } finally {
            setLocalSaving(false);
        }
    };

    useEffect(() => {
        let isMounted = true;
        const loadAddresses = async () => {
            setLoadingAddresses(true);
            try {
                const addrRes = await dispatch(fetchSavedAddresses()).unwrap();
                if (isMounted) setSavedAddresses(addrRes);
            } catch {
                if (isMounted && fallbackAddressesRef.current) setSavedAddresses(fallbackAddressesRef.current);
            } finally {
                if (isMounted) setLoadingAddresses(false);
            }
        };

        loadAddresses();

        return () => {
            isMounted = false;
        };
    }, [dispatch]);

    const handleAddAddressSubmit = async (e) => {
        e?.preventDefault();
        setBillingError("");
        setAddressZipError("");
        const zipErr = validatePostalCodeClient(newAddress.zipCode, newAddress.country);
        if (zipErr) {
            setAddressZipError(zipErr);
            setBillingError(zipErr);
            return;
        }
        setActionLoading(true);
        try {
            const updated = await dispatch(addSavedAddress(newAddress)).unwrap();
            setSavedAddresses(updated);
            setShowAddressModal(false);
            setBillingFeedback("Address saved to your address book.");
            setNewAddress({
                label: "Main",
                customLabel: "",
                street: "",
                city: "",
                state: "",
                zipCode: "",
                country: "",
                isDefault: false,
            });
            setTimeout(() => setBillingFeedback(""), 4000);
        } catch (err) {
            setBillingError(typeof err === "string" ? err : "Failed to save address");
        } finally {
            setActionLoading(false);
        }
    };

    const handleSetDefaultAddress = async (id) => {
        setActionLoading(true);
        setBillingFeedback("");
        setBillingError("");
        try {
            const updated = await dispatch(setDefaultSavedAddress(id)).unwrap();
            setSavedAddresses(updated);
            setBillingFeedback("Default address updated.");
            setTimeout(() => setBillingFeedback(""), 4000);
        } catch (err) {
            setBillingError(typeof err === "string" ? err : "Failed to set default address");
        } finally {
            setActionLoading(false);
        }
    };

    const handleDeleteAddressConfirm = async () => {
        if (!addressToDelete) return;
        setActionLoading(true);
        setBillingFeedback("");
        setBillingError("");
        try {
            const updated = await dispatch(removeSavedAddress(addressToDelete._id)).unwrap();
            setSavedAddresses(updated);
            setAddressToDelete(null);
            setBillingFeedback("Saved address removed.");
            setTimeout(() => setBillingFeedback(""), 4000);
        } catch (err) {
            setBillingError(typeof err === "string" ? err : "Failed to remove address");
        } finally {
            setActionLoading(false);
        }
    };

    if (!user || !["user", "organizer", "admin", "headAdmin"].includes(user.role)) {
        return (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 text-sm text-gray-600 dark:text-gray-300">
                Billing is not available for this account.
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {billingFeedback && (
                <div className="p-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 rounded-xl text-sm font-medium">
                    {billingFeedback}
                </div>
            )}
            {billingError && (
                <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-xl text-sm font-medium">
                    {billingError}
                </div>
            )}

            {/* ================= Billing Info ================= */}
            <section className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 space-y-6 shadow-xs">
                <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                        Billing Information
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        Invoices and payment receipts will be generated using these address details.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="md:col-span-2">
                        <Input
                            label="Billing Address"
                            value={billing.address || ""}
                            onChange={(val) => onChange?.({ ...billing, address: val })}
                            placeholder="123 Financial Way, Suite 100"
                        />
                    </div>
                    <Input
                        label="City"
                        value={billing.city || ""}
                        onChange={(val) => onChange?.({ ...billing, city: val })}
                        placeholder="San Francisco"
                    />
                    <Input
                        label="State / Province"
                        value={billing.state || ""}
                        onChange={(val) => onChange?.({ ...billing, state: val })}
                        placeholder="CA"
                    />
                    <Input
                        label="ZIP / Postal Code"
                        value={billing.zip || ""}
                        error={zipVerificationError}
                        onChange={(val) => {
                            setZipVerificationError("");
                            onChange?.({ ...billing, zip: val });
                        }}
                        placeholder="94105 / 400001"
                    />
                    <Input
                        label="Country"
                        value={billing.country || ""}
                        onChange={(val) => {
                            setZipVerificationError("");
                            onChange?.({ ...billing, country: val });
                        }}
                        placeholder="India"
                    />
                    <Input
                        label="Business Name (Optional)"
                        value={billing.businessName || ""}
                        onChange={(val) => onChange?.({ ...billing, businessName: val })}
                        placeholder="Acme Events Pvt Ltd"
                    />
                    <Input
                        label="Tax ID / GSTIN (Optional)"
                        value={billing.taxId || ""}
                        onChange={(val) => onChange?.({ ...billing, taxId: val })}
                        placeholder="27AABCU9603R1ZM"
                    />
                </div>

                <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-700">
                    <SaveButton onClick={handleSaveBilling} loading={saving || localSaving}>
                        Update Billing Address
                    </SaveButton>
                </div>
            </section>

            {/* ================= Saved Addresses Book ================= */}
            <section className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 shadow-xs space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                            Saved Addresses
                        </h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                            Organize Main, Home, Office, or Work billing addresses for faster checkout.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowAddressModal(true)}
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium transition cursor-pointer self-start sm:self-auto"
                    >
                        + Add Address
                    </button>
                </div>

                {loadingAddresses ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400 py-4 text-center">Loading saved addresses...</p>
                ) : savedAddresses.length > 0 ? (
                    <div className="space-y-3">
                        {savedAddresses.map((addr) => {
                            const tagText = addr.label === "Other" && addr.customLabel ? addr.customLabel : addr.label;
                            return (
                                <div
                                    key={addr._id}
                                    className="p-4 border border-gray-200 dark:border-gray-700 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gray-50/50 dark:bg-gray-750/50"
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                                {tagText}
                                            </span>
                                            {addr.isDefault && (
                                                <span className="text-[10px] uppercase tracking-wider font-bold bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300 px-2 py-0.5 rounded-full border border-green-200 dark:border-green-800">
                                                    Default
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                            {addr.street}
                                        </p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                            {addr.city}, {addr.state} {addr.zipCode}
                                            {addr.country ? `, ${addr.country}` : ""}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-2 self-end sm:self-auto">
                                        {!addr.isDefault && (
                                            <button
                                                type="button"
                                                disabled={actionLoading}
                                                onClick={() => handleSetDefaultAddress(addr._id)}
                                                className="px-3 py-1.5 text-xs text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-lg font-medium transition cursor-pointer"
                                            >
                                                Make Default
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={actionLoading}
                                            onClick={() => setAddressToDelete(addr)}
                                            className="px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg font-medium transition cursor-pointer"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="p-8 border border-dashed border-gray-200 dark:border-gray-700 rounded-xl text-center space-y-2 bg-gray-50/50 dark:bg-gray-750/30">
                        <p className="font-semibold text-gray-800 dark:text-gray-200 text-sm">No saved addresses yet</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                            Save Main, Home, or Office addresses to prefill event checkout in one click.
                        </p>
                    </div>
                )}
            </section>

            {/* Modal: Add Saved Address */}
            <Modal
                isOpen={showAddressModal}
                onClose={() => {
                    if (!actionLoading) {
                        setShowAddressModal(false);
                        setBillingError("");
                    }
                }}
                title="Add Saved Address"
                subtitle="Label this address (e.g. Main, Office) for quick selection during ticket checkout."
                maxWidth="max-w-md"
                loading={actionLoading}
                footer={
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 w-full">
                        <button
                            type="button"
                            onClick={() => setShowAddressModal(false)}
                            disabled={actionLoading}
                            className="px-4 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="add-saved-address-form"
                            disabled={actionLoading}
                            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                        >
                            {actionLoading ? "Saving..." : "Save Address"}
                        </button>
                    </div>
                }
            >
                <Form id="add-saved-address-form" onSubmit={handleAddAddressSubmit} className="space-y-4">
                    {billingError && (
                        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-lg text-xs font-medium">
                            {billingError}
                        </div>
                    )}
                    <Select
                        label="Address Qualifier"
                        value={newAddress.label}
                        onChange={(val) => setNewAddress({ ...newAddress, label: val })}
                        options={ADDRESS_LABEL_OPTIONS}
                        variant="form"
                    />
                    {newAddress.label === "Other" && (
                        <Input
                            label="Custom Label *"
                            required
                            value={newAddress.customLabel}
                            onChange={(val) => setNewAddress({ ...newAddress, customLabel: val })}
                            placeholder="e.g. Studio, Parents' House"
                        />
                    )}
                    <Input
                        label="Street Address *"
                        required
                        value={newAddress.street}
                        onChange={(val) => setNewAddress({ ...newAddress, street: val })}
                        placeholder="123 Main Street, Apt 4B"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="City *"
                            required
                            value={newAddress.city}
                            onChange={(val) => setNewAddress({ ...newAddress, city: val })}
                            placeholder="City"
                        />
                        <Input
                            label="State *"
                            required
                            value={newAddress.state}
                            onChange={(val) => setNewAddress({ ...newAddress, state: val })}
                            placeholder="State"
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="ZIP / Postal Code *"
                            required
                            error={addressZipError}
                            value={newAddress.zipCode}
                            onChange={(val) => {
                                setAddressZipError("");
                                setNewAddress({ ...newAddress, zipCode: val });
                            }}
                            placeholder="302001"
                        />
                        <Input
                            label="Country"
                            value={newAddress.country}
                            onChange={(val) => {
                                setAddressZipError("");
                                setNewAddress({ ...newAddress, country: val });
                            }}
                            placeholder="India"
                        />
                    </div>
                    <Checkbox
                        label="Set as default billing address"
                        checked={newAddress.isDefault}
                        onChange={(checked) => setNewAddress({ ...newAddress, isDefault: checked })}
                    />
                </Form>
            </Modal>

            {/* Confirm Delete Saved Address */}
            <ConfirmDialog
                isOpen={!!addressToDelete}
                onClose={() => setAddressToDelete(null)}
                onConfirm={handleDeleteAddressConfirm}
                title="Remove Saved Address?"
                variant="danger"
                confirmText="Remove"
                cancelText="Cancel"
                loading={actionLoading}
            >
                {addressToDelete && (
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                        Are you sure you want to remove{" "}
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                            {addressToDelete.label === "Other" && addressToDelete.customLabel
                                ? addressToDelete.customLabel
                                : addressToDelete.label}
                        </span>{" "}
                        ({addressToDelete.street}, {addressToDelete.city})?
                    </p>
                )}
            </ConfirmDialog>
        </div>
    );
}