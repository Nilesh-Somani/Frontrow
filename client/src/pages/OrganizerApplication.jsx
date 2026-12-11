import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ProfileIcon } from "../components/Icon";
import CategorySelector from "../components/events/CategorySelector";
import { fetchCategories } from "../store/category/categorySlice";
import { getMe } from "../store/user/userSlice";
import {
    Select,
    DatePicker,
    Input,
    Textarea,
    FileUpload,
    Form,
} from "../ui";
import axios from "../api/axios";
import { usePageTitle } from "../hooks/usePageTitle";
import { loadRazorpay } from "../utils/loadRazorpay";
import {
    getOrganizerAppDraft,
    setOrganizerAppDraft,
    clearOrganizerAppDraft,
} from "../utils/storage";

const FALLBACK_SINGLE_EVENT_TYPES = [
    { _id: "music", name: "Music", slug: "music" },
    { _id: "technology", name: "Technology", slug: "technology" },
    { _id: "art", name: "Art", slug: "art" },
    { _id: "science", name: "Science", slug: "science" },
    { _id: "sports", name: "Sports", slug: "sports" },
    { _id: "fitness", name: "Fitness", slug: "fitness" },
    { _id: "food", name: "Food", slug: "food" },
    { _id: "drink", name: "Drink", slug: "drink" },
    { _id: "business", name: "Business", slug: "business" },
    { _id: "education", name: "Education", slug: "education" },
    { _id: "health", name: "Health", slug: "health" },
    { _id: "wellness", name: "Wellness", slug: "wellness" },
    { _id: "culture", name: "Culture", slug: "culture" },
];

export default function OrganizerApplication() {
    usePageTitle("Become an Organizer");
    const dispatch = useDispatch();
    const { categories: storeCategories = [] } = useSelector((state) => state.categories || {});
    const authUser = useSelector((state) => state.auth?.user);
    const userId = authUser?._id || "guest";

    const [formFields, setFormFields] = useState(() => {
        const localDraft = getOrganizerAppDraft(userId);
        const f = localDraft?.fields || {};
        return {
            firstName: f.firstName || authUser?.profile?.firstName || "",
            lastName: f.lastName || authUser?.profile?.lastName || "",
            email: f.email || authUser?.email || "",
            phone: f.phone || authUser?.profile?.phone || "",
            dateOfBirth:
                f.dateOfBirth ||
                (authUser?.organizerProfile?.personalInfo?.dateOfBirth
                    ? String(authUser.organizerProfile.personalInfo.dateOfBirth).slice(0, 10)
                    : ""),
            businessName: f.businessName || authUser?.organizerProfile?.businessInfo?.businessName || "",
            businessType: f.businessType || authUser?.organizerProfile?.businessInfo?.businessType || "Individual",
            businessAddress: f.businessAddress || authUser?.organizerProfile?.businessInfo?.address || "",
            businessPhone: f.businessPhone || authUser?.organizerProfile?.businessInfo?.phone || "",
            businessEmail: f.businessEmail || authUser?.organizerProfile?.businessInfo?.email || "",
            website: f.website || authUser?.organizerProfile?.businessInfo?.website || "",
            venueName: f.venueName || authUser?.organizerProfile?.venueInfo?.name || "",
            venueType: f.venueType || authUser?.organizerProfile?.venueInfo?.type || "Indoor Venue",
            venueAddress: f.venueAddress || authUser?.organizerProfile?.venueInfo?.address || "",
            venueCapacity: f.venueCapacity ?? authUser?.organizerProfile?.venueInfo?.capacity ?? "",
            venueCost: f.venueCost ?? authUser?.organizerProfile?.venueInfo?.costPerDay ?? "",
            venueDescription: f.venueDescription || authUser?.organizerProfile?.venueInfo?.description || "",
            experience: f.experience || authUser?.organizerProfile?.experience || "",
            additionalInfo: f.additionalInfo || "",
            payoutMethod: f.payoutMethod || authUser?.organizerProfile?.payoutPreferences?.primaryMethod || "bank",
            payoutSchedule: f.payoutSchedule || authUser?.organizerProfile?.payoutPreferences?.payoutSchedule || "after_event",
            duringEventAdvancePercent:
                f.duringEventAdvancePercent ??
                authUser?.organizerProfile?.payoutPreferences?.duringEventAdvancePercent ??
                50,
            payoutAccountHolder:
                f.payoutAccountHolder ||
                authUser?.organizerProfile?.payoutPreferences?.bank?.accountHolder ||
                `${authUser?.profile?.firstName || ""} ${authUser?.profile?.lastName || ""}`.trim(),
            payoutBankName: f.payoutBankName || authUser?.organizerProfile?.payoutPreferences?.bank?.bankName || "",
            payoutAccountNumber: f.payoutAccountNumber || authUser?.organizerProfile?.payoutPreferences?.bank?.accountNumber || "",
            payoutIfsc: f.payoutIfsc || authUser?.organizerProfile?.payoutPreferences?.bank?.ifsc || "",
            payoutUpiVpa: f.payoutUpiVpa || authUser?.organizerProfile?.payoutPreferences?.upi?.vpa || "",
        };
    });

    const [selectedEventTypes, setSelectedEventTypes] = useState(() => {
        const localDraft = getOrganizerAppDraft(userId);
        return Array.isArray(localDraft?.selectedEventTypes)
            ? localDraft.selectedEventTypes
            : authUser?.organizerProfile?.eventTypes || [];
    });

    // Controlled document files + existing uploaded URLs from draft
    const [businessLicenseFile, setBusinessLicenseFile] = useState(null);
    const [insuranceFile, setInsuranceFile] = useState(null);
    const [identityFile, setIdentityFile] = useState(null);
    const [venuePhotoFiles, setVenuePhotoFiles] = useState([]);
    const [existingFiles, setExistingFiles] = useState(() => {
        const localDraft = getOrganizerAppDraft(userId);
        return {
            businessLicense:
                localDraft?.existingFiles?.businessLicense ||
                authUser?.organizerProfile?.documents?.license ||
                "",
            insuranceDocument:
                localDraft?.existingFiles?.insuranceDocument ||
                authUser?.organizerProfile?.documents?.insurance ||
                "",
            identityDocument:
                localDraft?.existingFiles?.identityDocument ||
                authUser?.organizerProfile?.documents?.identity ||
                "",
            venuePhotos:
                localDraft?.existingFiles?.venuePhotos ||
                authUser?.organizerProfile?.venueInfo?.photos ||
                [],
        };
    });

    const [eventTypesError, setEventTypesError] = useState(false);
    const [loading, setLoading] = useState(false);
    const [draftStatus, setDraftStatus] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const hydratedRef = useRef(false);

    useEffect(() => {
        dispatch(fetchCategories());
    }, [dispatch]);

    // Hydrate partial draft from DB asynchronously
    useEffect(() => {
        if (hydratedRef.current) return;
        hydratedRef.current = true;

        if (authUser?._id) {
            axios
                .get("/users/organizer-application/draft")
                .then((res) => {
                    const dbDraft = res.data?.data?.draft;
                    if (dbDraft?.fields) {
                        setFormFields((prev) => ({
                            ...prev,
                            ...dbDraft.fields,
                            firstName: dbDraft.fields.firstName || prev.firstName || authUser.profile?.firstName || "",
                            lastName: dbDraft.fields.lastName || prev.lastName || authUser.profile?.lastName || "",
                            email: dbDraft.fields.email || prev.email || authUser.email || "",
                            phone: dbDraft.fields.phone || prev.phone || authUser.profile?.phone || "",
                            payoutAccountHolder:
                                dbDraft.fields.payoutAccountHolder ||
                                prev.payoutAccountHolder ||
                                `${authUser.profile?.firstName || ""} ${authUser.profile?.lastName || ""}`.trim(),
                        }));
                        if (Array.isArray(dbDraft.selectedEventTypes)) {
                            setSelectedEventTypes(dbDraft.selectedEventTypes);
                        }
                        if (dbDraft.existingFiles) {
                            setExistingFiles((prev) => ({ ...prev, ...dbDraft.existingFiles }));
                        }
                        setDraftStatus("Restored saved draft");
                    }
                })
                .catch(() => {});
        }
    }, [authUser, userId]);

    // Auto-save partial progress to sessionStorage immediately & DB (debounced)
    useEffect(() => {
        const draftPayload = {
            fields: formFields,
            selectedEventTypes,
            existingFiles,
        };
        setOrganizerAppDraft(draftPayload, userId);

        if (!authUser?._id) return;
        const timer = setTimeout(() => {
            axios
                .put("/users/organizer-application/draft", { draft: draftPayload })
                .then(() => {
                    setDraftStatus("Draft saved");
                })
                .catch(() => {});
        }, 800);
        return () => clearTimeout(timer);
    }, [formFields, selectedEventTypes, existingFiles, authUser?._id, userId]);

    const updateField = (name, value) => {
        setFormFields((prev) => ({ ...prev, [name]: value }));
    };

    const handleDiscardDraft = async () => {
        clearOrganizerAppDraft(userId);
        if (authUser?._id) {
            await axios.delete("/users/organizer-application/draft").catch(() => {});
        }
        setDraftStatus("Draft cleared");
    };

    const availableCategoryOptions = useMemo(
        () => (storeCategories.length > 0 ? storeCategories : FALLBACK_SINGLE_EVENT_TYPES),
        [storeCategories]
    );

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setMessage("");

        if (selectedEventTypes.length === 0) {
            setEventTypesError(true);
            setError("Please select or add at least one event category.");
            return;
        }
        if (
            formFields.payoutMethod === "bank" &&
            (!formFields.payoutAccountHolder.trim() ||
                !formFields.payoutAccountNumber.trim() ||
                !formFields.payoutIfsc.trim())
        ) {
            setError("Please complete your bank payout details (Account Holder, Account Number, and IFSC).");
            return;
        }
        if (formFields.payoutMethod === "upi" && !formFields.payoutUpiVpa.includes("@")) {
            setError("Please provide a valid UPI ID (VPA) for payouts.");
            return;
        }

        const hasLicense = Boolean(businessLicenseFile || existingFiles.businessLicense);
        const hasInsurance = Boolean(insuranceFile || existingFiles.insuranceDocument);
        const hasIdentity = Boolean(identityFile || existingFiles.identityDocument);
        const hasVenuePhotos = Boolean(
            venuePhotoFiles.length > 0 || existingFiles.venuePhotos?.length > 0
        );

        if (!hasLicense || !hasInsurance || !hasIdentity || !hasVenuePhotos) {
            setError("Please attach all required documents (License, Insurance, Identity, and at least one Venue Photo).");
            return;
        }

        setEventTypesError(false);
        setLoading(true);
        try {
            const formData = new FormData();
            Object.entries(formFields).forEach(([k, v]) => {
                if (v !== undefined && v !== null) {
                    formData.set(k, String(v));
                }
            });
            formData.set("eventTypes", JSON.stringify(selectedEventTypes));
            formData.set("existingFiles", JSON.stringify(existingFiles));

            if (businessLicenseFile) formData.append("businessLicense", businessLicenseFile);
            if (insuranceFile) formData.append("insuranceDocument", insuranceFile);
            if (identityFile) formData.append("identityDocument", identityFile);
            venuePhotoFiles.forEach((photo) => {
                formData.append("venuePhotos", photo);
            });

            const orderRes = await axios.post("/payments/organizer-registration/order", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            const order = orderRes.data?.data;

            const finalizeVerification = async (verifyPayload) => {
                await axios.post("/payments/organizer-registration/verify", verifyPayload);
                clearOrganizerAppDraft(userId);
                dispatch(getMe());
                setMessage(
                    "Application submitted and verified successfully! Our administration will review your organizer application within 3-5 business days."
                );
            };

            if (order?.isMockOrder || String(order?.orderId || "").startsWith("order_mock_")) {
                await finalizeVerification({
                    razorpay_order_id: order.orderId,
                    razorpay_payment_id: `pay_mock_${Date.now()}`,
                    razorpay_signature: "mock_dev_signature",
                });
                setLoading(false);
                return;
            }

            const loaded = await loadRazorpay();
            if (!loaded || !window.Razorpay) {
                throw new Error("Razorpay checkout script failed to load. Please check your internet connection.");
            }

            const rzp = new window.Razorpay({
                key: order.razorpayKeyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
                amount: order.amount,
                currency: order.currency || "INR",
                order_id: order.orderId,
                name: "Frontrow",
                description: "Organizer Registration & Verification Fee",
                prefill: order.prefill || {
                    name: `${formFields.firstName} ${formFields.lastName}`.trim(),
                    email: formFields.email,
                    contact: formFields.phone,
                },
                notes: order.notes || {},
                handler: async (response) => {
                    try {
                        await finalizeVerification({
                            razorpay_order_id: response.razorpay_order_id || order.orderId,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature,
                        });
                    } catch (verifyErr) {
                        setError(
                            verifyErr.response?.data?.message ||
                                verifyErr.message ||
                                "Payment verification failed."
                        );
                    } finally {
                        setLoading(false);
                    }
                },
                modal: {
                    ondismiss: () => {
                        setLoading(false);
                        setError("Registration payment was cancelled. Your application draft is safely saved.");
                    },
                },
                theme: { color: "#7c3aed" },
            });
            if (typeof rzp.on === "function") {
                rzp.on("payment.failed", (resp) => {
                    setLoading(false);
                    setError(
                        resp?.error?.description ||
                            resp?.error?.reason ||
                            "Payment failed inside Razorpay checkout."
                    );
                });
            }
            rzp.open();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    err.message ||
                    "Failed to submit organizer application. Please ensure all required fields and documents are attached."
            );
            setLoading(false);
        }
    };

    return (
        <main>
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <div className="text-center mb-8">
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-4">
                        Become an Event Organizer
                    </h1>
                    <p className="text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
                        Join our platform as an event organizer and start hosting amazing
                        events. Your progress is saved automatically as you fill out the form.
                    </p>
                    {draftStatus && (
                        <div className="mt-3 inline-flex items-center gap-3 px-3 py-1 rounded-full bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-xs text-purple-700 dark:text-purple-300">
                            <span>{draftStatus}</span>
                            <button
                                type="button"
                                onClick={handleDiscardDraft}
                                className="underline hover:text-purple-900 dark:hover:text-purple-100 cursor-pointer"
                            >
                                Clear Draft
                            </button>
                        </div>
                    )}
                </div>

                {message && (
                    <div className="mb-6 p-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 rounded-xl text-sm font-medium">
                        {message}
                    </div>
                )}
                {error && (
                    <div className="mb-6 p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-xl text-sm font-medium">
                        {error}
                    </div>
                )}

                <Form onSubmit={handleSubmit} className="space-y-8">
                    {/* Personal Information */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6 flex items-center gap-2">
                            <ProfileIcon size={20} />
                            Personal Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Input
                                label="First Name"
                                name="firstName"
                                size="lg"
                                required
                                value={formFields.firstName}
                                onChange={(val) => updateField("firstName", val)}
                                placeholder="Enter first name"
                            />
                            <Input
                                label="Last Name"
                                name="lastName"
                                size="lg"
                                required
                                value={formFields.lastName}
                                onChange={(val) => updateField("lastName", val)}
                                placeholder="Enter last name"
                            />
                            <Input
                                label="Email Address"
                                type="email"
                                name="email"
                                size="lg"
                                required
                                value={formFields.email}
                                onChange={(val) => updateField("email", val)}
                                placeholder="name@example.com"
                            />
                            <Input
                                label="Phone Number"
                                type="tel"
                                name="phone"
                                size="lg"
                                required
                                value={formFields.phone}
                                onChange={(val) => updateField("phone", val)}
                                placeholder="+91 98765 43210"
                            />
                            <DatePicker
                                label="Date of Birth"
                                labelClassName="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"
                                name="dateOfBirth"
                                value={formFields.dateOfBirth}
                                onChange={(val) => updateField("dateOfBirth", val)}
                                max={new Date().toISOString().split("T")[0]}
                                placeholder="Select date of birth"
                                required={true}
                                size="lg"
                            />
                        </div>
                    </div>

                    {/* Business Information */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6">
                            Business Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Input
                                label="Business Name"
                                name="businessName"
                                size="lg"
                                required
                                value={formFields.businessName}
                                onChange={(val) => updateField("businessName", val)}
                                placeholder="e.g. Acme Events LLC"
                            />
                            <div>
                                <Select
                                    label="Business Type"
                                    required
                                    value={formFields.businessType}
                                    onChange={(val) => updateField("businessType", val)}
                                    options={[
                                        { label: "Individual", value: "Individual" },
                                        { label: "LLC", value: "LLC" },
                                        { label: "Corporation", value: "Corporation" },
                                        { label: "Partnership", value: "Partnership" },
                                        { label: "Non-Profit", value: "Non-Profit" },
                                        { label: "Other", value: "Other" },
                                    ]}
                                />
                            </div>
                            <div className="md:col-span-2">
                                <Input
                                    label="Business Address"
                                    name="businessAddress"
                                    size="lg"
                                    required
                                    value={formFields.businessAddress}
                                    onChange={(val) => updateField("businessAddress", val)}
                                    placeholder="Street address, city, state, country"
                                />
                            </div>
                            <Input
                                label="Business Phone"
                                type="tel"
                                name="businessPhone"
                                size="lg"
                                value={formFields.businessPhone}
                                onChange={(val) => updateField("businessPhone", val)}
                                placeholder="+91 98765 00000"
                            />
                            <Input
                                label="Business Email"
                                type="email"
                                name="businessEmail"
                                size="lg"
                                value={formFields.businessEmail}
                                onChange={(val) => updateField("businessEmail", val)}
                                placeholder="contact@business.com"
                            />
                            <div className="md:col-span-2">
                                <Input
                                    label="Website"
                                    type="url"
                                    name="website"
                                    size="lg"
                                    value={formFields.website}
                                    onChange={(val) => updateField("website", val)}
                                    placeholder="https://www.example.com"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Venue Information */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6">
                            Venue Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Input
                                label="Venue Name"
                                name="venueName"
                                size="lg"
                                required
                                value={formFields.venueName}
                                onChange={(val) => updateField("venueName", val)}
                                placeholder="Grand Convention Hall"
                            />
                            <div>
                                <Select
                                    label="Venue Type"
                                    required
                                    value={formFields.venueType}
                                    onChange={(val) => updateField("venueType", val)}
                                    options={[
                                        { label: "Indoor Venue", value: "Indoor Venue" },
                                        { label: "Outdoor Venue", value: "Outdoor Venue" },
                                        { label: "Conference Center", value: "Conference Center" },
                                        { label: "Restaurant/Bar", value: "Restaurant/Bar" },
                                        { label: "Community Center", value: "Community Center" },
                                        { label: "Private Property", value: "Private Property" },
                                        { label: "Public Space", value: "Public Space" },
                                        { label: "Other", value: "Other" },
                                    ]}
                                />
                            </div>
                            <div className="md:col-span-2">
                                <Input
                                    label="Venue Address"
                                    name="venueAddress"
                                    size="lg"
                                    required
                                    value={formFields.venueAddress}
                                    onChange={(val) => updateField("venueAddress", val)}
                                    placeholder="123 Venue Street, City"
                                />
                            </div>
                            <Input
                                label="Capacity (people)"
                                type="number"
                                name="venueCapacity"
                                min={1}
                                size="lg"
                                required
                                value={formFields.venueCapacity}
                                onChange={(val) => updateField("venueCapacity", val)}
                                placeholder="250"
                            />
                            <Input
                                label="Rental Cost (per day)"
                                type="number"
                                name="venueCost"
                                min={0}
                                step="0.01"
                                placeholder="0.00"
                                size="lg"
                                required
                                value={formFields.venueCost}
                                onChange={(val) => updateField("venueCost", val)}
                            />
                            <div className="md:col-span-2">
                                <Textarea
                                    label="Venue Description"
                                    name="venueDescription"
                                    required
                                    rows={4}
                                    value={formFields.venueDescription}
                                    onChange={(val) => updateField("venueDescription", val)}
                                    placeholder="Describe your venue, amenities, and facilities..."
                                />
                            </div>
                        </div>
                    </div>

                    {/* Payout & Settlement Details */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 space-y-6">
                        <div>
                            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
                                Payout &amp; Settlement Preferences
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                Ticket sales are collected through the platform&apos;s Razorpay gateway and transferred to your payout account after deducting platform charges (10%).
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Select
                                label="Preferred Transfer Method"
                                required
                                value={formFields.payoutMethod}
                                onChange={(val) => updateField("payoutMethod", val)}
                                options={[
                                    { label: "Bank Transfer (NEFT / IMPS)", value: "bank" },
                                    { label: "UPI Transfer (Instant)", value: "upi" },
                                ]}
                            />
                            <Select
                                label="Default Payout Release Timing"
                                required
                                value={formFields.payoutSchedule}
                                onChange={(val) => updateField("payoutSchedule", val)}
                                options={[
                                    { label: "Immediate After Event Organizing", value: "after_event" },
                                    { label: "During Event (Funds to Pay Staff & Vendors)", value: "during_event" },
                                ]}
                            />
                        </div>

                        {formFields.payoutSchedule === "during_event" && (
                            <div className="max-w-xs">
                                <Input
                                    label="During-Event Advance (%)"
                                    type="number"
                                    min={10}
                                    max={90}
                                    value={formFields.duringEventAdvancePercent}
                                    onChange={(val) => updateField("duringEventAdvancePercent", val)}
                                    helperText="Portion released during event day for staff/venue operations; remainder settles immediately after."
                                />
                            </div>
                        )}

                        {formFields.payoutMethod === "bank" ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <Input
                                    label="Account Holder Name"
                                    required
                                    value={formFields.payoutAccountHolder}
                                    onChange={(val) => updateField("payoutAccountHolder", val)}
                                    placeholder="Legal account holder name"
                                />
                                <Input
                                    label="Bank Name"
                                    value={formFields.payoutBankName}
                                    onChange={(val) => updateField("payoutBankName", val)}
                                    placeholder="e.g. HDFC Bank, ICICI Bank"
                                />
                                <Input
                                    label="Bank Account Number"
                                    required
                                    value={formFields.payoutAccountNumber}
                                    onChange={(val) => updateField("payoutAccountNumber", val)}
                                    placeholder="Enter account number"
                                />
                                <Input
                                    label="IFSC / Routing Code"
                                    required
                                    value={formFields.payoutIfsc}
                                    onChange={(val) => updateField("payoutIfsc", val)}
                                    placeholder="e.g. HDFC0001234"
                                />
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <Input
                                    label="UPI ID (VPA)"
                                    required
                                    value={formFields.payoutUpiVpa}
                                    onChange={(val) => updateField("payoutUpiVpa", val)}
                                    placeholder="business@okhdfcbank"
                                />
                                <Input
                                    label="Account Holder Name"
                                    required
                                    value={formFields.payoutAccountHolder}
                                    onChange={(val) => updateField("payoutAccountHolder", val)}
                                    placeholder="Registered UPI account holder"
                                />
                            </div>
                        )}
                    </div>

                    {/* Experience & Event Types */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6">
                            Experience &amp; Event Categories
                        </h2>
                        <div className="mb-6">
                            <CategorySelector
                                categories={availableCategoryOptions}
                                selectedValues={selectedEventTypes}
                                onChange={(nextTypes) => {
                                    setSelectedEventTypes(nextTypes);
                                    if (nextTypes.length > 0) setEventTypesError(false);
                                }}
                                valueKey="name"
                                allowEventScope={false}
                                hasError={eventTypesError}
                                label="Event Categories You Plan to Organize *"
                                helperText="Select single-type categories or add a custom category. Admins may approve custom categories for global use, otherwise they stay available for your organizer account."
                            />
                            {eventTypesError && (
                                <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                                    Please select or add at least one event category.
                                </p>
                            )}
                        </div>
                        <Textarea
                            label="Previous Experience"
                            name="experience"
                            required
                            rows={4}
                            value={formFields.experience}
                            onChange={(val) => updateField("experience", val)}
                            placeholder="Describe your experience in event organization, management, or related fields..."
                        />
                    </div>

                    {/* Required Documents */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6">
                            Required Documents
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FileUpload
                                label="Business License"
                                name="businessLicense"
                                accept=".pdf,.jpg,.jpeg,.png"
                                required
                                value={businessLicenseFile}
                                existingFiles={existingFiles.businessLicense ? [existingFiles.businessLicense] : []}
                                onRemoveExisting={() =>
                                    setExistingFiles((prev) => ({ ...prev, businessLicense: "" }))
                                }
                                onChange={(file) => setBusinessLicenseFile(file)}
                                helperText="PDF, JPG, or PNG format"
                            />
                            <FileUpload
                                label="Insurance Document"
                                name="insuranceDocument"
                                accept=".pdf,.jpg,.jpeg,.png"
                                required
                                value={insuranceFile}
                                existingFiles={existingFiles.insuranceDocument ? [existingFiles.insuranceDocument] : []}
                                onRemoveExisting={() =>
                                    setExistingFiles((prev) => ({ ...prev, insuranceDocument: "" }))
                                }
                                onChange={(file) => setInsuranceFile(file)}
                                helperText="PDF, JPG, or PNG format"
                            />
                            <FileUpload
                                label="Identity Document"
                                name="identityDocument"
                                accept=".pdf,.jpg,.jpeg,.png"
                                required
                                value={identityFile}
                                existingFiles={existingFiles.identityDocument ? [existingFiles.identityDocument] : []}
                                onRemoveExisting={() =>
                                    setExistingFiles((prev) => ({ ...prev, identityDocument: "" }))
                                }
                                onChange={(file) => setIdentityFile(file)}
                                helperText="Driver's License, Passport, or ID Card"
                            />
                            <FileUpload
                                label="Venue Photos"
                                name="venuePhotos"
                                accept=".jpg,.jpeg,.png"
                                multiple
                                maxFiles={6}
                                required
                                value={venuePhotoFiles}
                                existingFiles={existingFiles.venuePhotos || []}
                                onRemoveExisting={(idx) =>
                                    setExistingFiles((prev) => ({
                                        ...prev,
                                        venuePhotos: (prev.venuePhotos || []).filter((_, i) => i !== idx),
                                    }))
                                }
                                onChange={(files) => setVenuePhotoFiles(Array.isArray(files) ? files : [])}
                                helperText="Upload up to 6 venue photos (JPG or PNG). Remove individual photos anytime."
                            />
                        </div>
                    </div>

                    {/* Additional Information */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6">
                            Additional Information
                        </h2>
                        <Textarea
                            label="Additional Comments"
                            name="additionalInfo"
                            rows={4}
                            value={formFields.additionalInfo}
                            onChange={(val) => updateField("additionalInfo", val)}
                            placeholder="Any additional information you'd like to share..."
                        />
                    </div>

                    {/* Submit */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 text-center">
                        <button
                            type="submit"
                            disabled={loading}
                            className="font-medium rounded-lg bg-linear-to-r from-purple-600 to-pink-600 text-white px-8 py-3 shadow-md hover:from-purple-700 hover:to-pink-700 transition cursor-pointer disabled:opacity-50"
                        >
                            {loading ? "Submitting Application..." : "Submit Application & Complete Verification"}
                        </button>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-4">
                            By submitting this application, you agree to our terms and
                            conditions. We will review your application within 3–5 business
                            days.
                        </p>
                    </div>
                </Form>
            </div>
        </main>
    );
}
