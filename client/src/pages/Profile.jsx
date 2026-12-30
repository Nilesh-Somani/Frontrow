import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, Navigate, useLocation, useParams, useNavigate } from "react-router-dom";
import axios from "../api/axios";
import {
    getMe,
    updateProfile,
    updateOrganizerProfile,
    updateSettings,
    restoreAvatarVersion,
    deleteAvatarVersion,
} from "../store/user/userSlice";
import { uploadImage } from "../store/upload/uploadSlice";
import { Input, Textarea, Switch, DatePicker } from "../ui";
import AvatarUpload from "../ui/AvatarUpload";
import OrganizerVenuesManager from "../components/events/OrganizerVenuesManager";
import { buildUserProfileUrl } from "../utils/routeUtils";
import { usePageTitle } from "../hooks/usePageTitle";
import { usePreferences } from "../hooks/usePreferences";
import Tooltip from "../ui/Tooltip";
import {
    AuthUserIcon,
    ViewIcon,
    LocationIcon,
    LinkIcon,
    CalendarOutlineIcon,
    MailIcon,
    PhoneIcon,
    CloseIcon,
} from "../components/Icon";

export default function Profile() {
    const dispatch = useDispatch();
    const { formatDate } = usePreferences();
    const { section, identifier } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const authUser = useSelector((state) => state.auth?.user);
    const userRole = authUser?.role || "user";
    const isOrganizer = userRole === "organizer";

    const isPublicView = Boolean(identifier && identifier !== "section");
    const isSelf = Boolean(
        isPublicView &&
        authUser &&
        (identifier === authUser.userId ||
            identifier === authUser._id?.toString() ||
            identifier === authUser.id?.toString())
    );

    // Normalize section parameter for tabs
    const activeTab = useMemo(() => {
        if (!section || section === "general") return "general";
        if (section === "organizer" || section === "organization") return "organizer";
        if (section === "privacy" || section === "visibility") return "privacy";
        return "general";
    }, [section]);

    const handleTabChange = (tabId) => {
        if (tabId === "general") {
            navigate("/profile");
        } else {
            navigate(`/profile/section/${tabId}`);
        }
    };

    // UI feedback state
    const [initialLoading, setInitialLoading] = useState(!authUser && !isPublicView);
    const [saving, setSaving] = useState(false);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [successMessage, setSuccessMessage] = useState("");
    const [errorMessage, setErrorMessage] = useState("");

    // Baseline authoritative state
    const [baselineProfile, setBaselineProfile] = useState(() => {
        const p = authUser?.profile || {};
        const addr = p.address || {};
        return {
            firstName: p.firstName || "",
            middleName: p.middleName || "",
            lastName: p.lastName || "",
            phone: p.phone || "",
            dateOfBirth: p.dateOfBirth ? String(p.dateOfBirth).split("T")[0] : "",
            bio: p.bio || "",
            website: p.website || "",
            avatar: p.avatar || "",
            avatarHistory: Array.isArray(p.avatarHistory) ? p.avatarHistory : [],
            street: addr.street || "",
            city: addr.city || "",
            state: addr.state || "",
            zipCode: addr.zipCode || "",
            country: addr.country || "",
        };
    });

    const [baselineOrg, setBaselineOrg] = useState(() => {
        const org = authUser?.organizerProfile?.businessInfo || {};
        const pi = authUser?.organizerProfile?.personalInfo || {};
        return {
            businessName: org.businessName || "",
            registrationNumber: org.registrationNumber || "",
            taxId: org.taxId || "",
            phone: org.phone || "",
            address: org.address || "",
            website: org.website || "",
            dateOfBirth: pi.dateOfBirth ? String(pi.dateOfBirth).split("T")[0] : "",
        };
    });

    const [baselinePrivacy, setBaselinePrivacy] = useState(() => {
        const priv = authUser?.privacy || {};
        const pv = priv.profileVisibility || {};
        return {
            isProfilePublic: priv.isProfilePublic !== undefined ? priv.isProfilePublic : true,
            showEmail: priv.showEmail !== undefined ? priv.showEmail : false,
            showPhone: priv.showPhone !== undefined ? priv.showPhone : false,
            profileVisibility: {
                avatar: pv.avatar !== undefined ? pv.avatar : true,
                displayName: pv.displayName !== undefined ? pv.displayName : true,
                bio: pv.bio !== undefined ? pv.bio : true,
                email: pv.email !== undefined ? pv.email : Boolean(priv.showEmail),
                phone: pv.phone !== undefined ? pv.phone : Boolean(priv.showPhone),
                location: pv.location !== undefined ? pv.location : true,
                website: pv.website !== undefined ? pv.website : true,
                dateOfBirth: pv.dateOfBirth !== undefined ? pv.dateOfBirth : false,
                businessName: pv.businessName !== undefined ? pv.businessName : true,
                businessBio: pv.businessBio !== undefined ? pv.businessBio : true,
                businessWebsite: pv.businessWebsite !== undefined ? pv.businessWebsite : true,
                businessLocation: pv.businessLocation !== undefined ? pv.businessLocation : true,
                businessEmail: pv.businessEmail !== undefined ? pv.businessEmail : Boolean(priv.showEmail),
                businessPhone: pv.businessPhone !== undefined ? pv.businessPhone : Boolean(priv.showPhone),
                eventTypes: pv.eventTypes !== undefined ? pv.eventTypes : true,
            },
        };
    });

    // Editable form state
    const [profileData, setProfileData] = useState(baselineProfile);
    const [orgData, setOrgData] = useState(baselineOrg);
    const [privacyData, setPrivacyData] = useState(baselinePrivacy);

    // Track dirty states
    const isProfileDirty = useMemo(() => {
        return Object.keys(baselineProfile).some(
            (key) => key !== "avatarHistory" && (profileData[key] || "") !== (baselineProfile[key] || "")
        );
    }, [profileData, baselineProfile]);

    const isOrgDirty = useMemo(() => {
        return Object.keys(baselineOrg).some(
            (key) => (orgData[key] || "") !== (baselineOrg[key] || "")
        );
    }, [orgData, baselineOrg]);

    const isProfileDirtyRef = useRef(isProfileDirty);
    const isOrgDirtyRef = useRef(isOrgDirty);
    useEffect(() => {
        isProfileDirtyRef.current = isProfileDirty;
    }, [isProfileDirty]);
    useEffect(() => {
        isOrgDirtyRef.current = isOrgDirty;
    }, [isOrgDirty]);

    // Public profile state for viewing public profile
    const [publicUser, setPublicUser] = useState(null);
    const [publicLoading, setPublicLoading] = useState(isPublicView);
    const [publicError, setPublicError] = useState(null);
    const hasFetchedSelfRef = useRef(false);

    const isOwnPublicProfile = Boolean(
        isSelf ||
        publicUser?.isOwner ||
        (authUser && publicUser && (publicUser._id === authUser._id || publicUser.userId === authUser.userId))
    );

    const publicDisplayName = useMemo(() => {
        if (!publicUser) return "";
        const name = `${publicUser.profile?.firstName || ""} ${publicUser.profile?.lastName || ""}`.trim();
        return name || publicUser.userId || "User Profile";
    }, [publicUser]);

    usePageTitle(isPublicView ? publicDisplayName : "Profile", {
        isDynamic: isPublicView,
        fallback: isPublicView ? "User Profile" : "Profile",
    });

    useEffect(() => {
        if (!isPublicView || !identifier) return;

        let isMounted = true;
        Promise.resolve()
            .then(() => {
                if (!isMounted) return null;
                setPublicLoading(true);
                setPublicError(null);
                return axios.get(`/users/profile/${identifier}`);
            })
            .then((res) => {
                if (isMounted && res) {
                    setPublicUser(res.data?.data || null);
                }
            })
            .catch((err) => {
                if (isMounted) {
                    const status = err.response?.status;
                    const msg =
                        err.response?.data?.message ||
                        (status === 403
                            ? "This profile is private."
                            : "This user profile is unavailable or does not exist.");
                    setPublicError(msg);
                }
            })
            .finally(() => {
                if (isMounted) setPublicLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [isPublicView, identifier]);

    // Fresh authoritative fetch from DB on mount
    useEffect(() => {
        if (isPublicView || hasFetchedSelfRef.current) {
            return;
        }
        hasFetchedSelfRef.current = true;
        let isMounted = true;
        dispatch(getMe())
            .unwrap()
            .then((freshUser) => {
                if (!isMounted || !freshUser) return;
                const p = freshUser.profile || {};
                const addr = p.address || {};
                const freshP = {
                    firstName: p.firstName || "",
                    middleName: p.middleName || "",
                    lastName: p.lastName || "",
                    phone: p.phone || "",
                    dateOfBirth: p.dateOfBirth ? String(p.dateOfBirth).split("T")[0] : "",
                    bio: p.bio || "",
                    website: p.website || "",
                    avatar: p.avatar || "",
                    avatarHistory: Array.isArray(p.avatarHistory) ? p.avatarHistory : [],
                    street: addr.street || "",
                    city: addr.city || "",
                    state: addr.state || "",
                    zipCode: addr.zipCode || "",
                    country: addr.country || "",
                };
                setBaselineProfile(freshP);
                setProfileData((current) => (isProfileDirtyRef.current ? current : freshP));

                const org = freshUser.organizerProfile?.businessInfo || {};
                const pi = freshUser.organizerProfile?.personalInfo || {};
                const freshOrg = {
                    businessName: org.businessName || "",
                    registrationNumber: org.registrationNumber || "",
                    taxId: org.taxId || "",
                    phone: org.phone || "",
                    address: org.address || "",
                    website: org.website || "",
                    dateOfBirth: pi.dateOfBirth ? String(pi.dateOfBirth).split("T")[0] : "",
                };
                setBaselineOrg(freshOrg);
                setOrgData((current) => (isOrgDirtyRef.current ? current : freshOrg));

                const priv = freshUser.privacy || {};
                const pv = priv.profileVisibility || {};
                const freshPriv = {
                    isProfilePublic: priv.isProfilePublic !== undefined ? priv.isProfilePublic : true,
                    showEmail: priv.showEmail !== undefined ? priv.showEmail : false,
                    showPhone: priv.showPhone !== undefined ? priv.showPhone : false,
                    profileVisibility: {
                        avatar: pv.avatar !== undefined ? pv.avatar : true,
                        displayName: pv.displayName !== undefined ? pv.displayName : true,
                        bio: pv.bio !== undefined ? pv.bio : true,
                        email: pv.email !== undefined ? pv.email : Boolean(priv.showEmail),
                        phone: pv.phone !== undefined ? pv.phone : Boolean(priv.showPhone),
                        location: pv.location !== undefined ? pv.location : true,
                        website: pv.website !== undefined ? pv.website : true,
                        dateOfBirth: pv.dateOfBirth !== undefined ? pv.dateOfBirth : false,
                        businessName: pv.businessName !== undefined ? pv.businessName : true,
                        businessBio: pv.businessBio !== undefined ? pv.businessBio : true,
                        businessWebsite: pv.businessWebsite !== undefined ? pv.businessWebsite : true,
                        businessLocation: pv.businessLocation !== undefined ? pv.businessLocation : true,
                        businessEmail: pv.businessEmail !== undefined ? pv.businessEmail : Boolean(priv.showEmail),
                        businessPhone: pv.businessPhone !== undefined ? pv.businessPhone : Boolean(priv.showPhone),
                        eventTypes: pv.eventTypes !== undefined ? pv.eventTypes : true,
                    },
                };
                setBaselinePrivacy(freshPriv);
                setPrivacyData(freshPriv);
            })
            .catch((err) => {
                if (isMounted) {
                    setErrorMessage(typeof err === "string" ? err : "Failed to load latest profile from database.");
                }
            })
            .finally(() => {
                if (isMounted) setInitialLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [dispatch, isPublicView]);

    const handleProfileChange = useCallback((field, val) => {
        const value = val && typeof val === "object" && "target" in val ? val.target.value : val;
        setProfileData((prev) => ({ ...prev, [field]: value }));
        setErrorMessage("");
    }, []);

    const handleOrgChange = useCallback((field, val) => {
        const value = val && typeof val === "object" && "target" in val ? val.target.value : val;
        setOrgData((prev) => ({ ...prev, [field]: value }));
        setErrorMessage("");
    }, []);

    const [pendingAvatarMeta, setPendingAvatarMeta] = useState(null);

    // Avatar upload handler (Section 13) with duplicate detection
    const handleAvatarSelect = async (file) => {
        setErrorMessage("");
        setSuccessMessage("");
        if (!file) {
            setPendingAvatarMeta(null);
            handleProfileChange("avatar", "");
            return;
        }

        try {
            setAvatarUploading(true);
            const uploadResult = await dispatch(uploadImage({ file, folder: "avatars" })).unwrap();
            const avatarUrl = uploadResult?.url || uploadResult;
            if (avatarUrl) {
                setPendingAvatarMeta({
                    publicId: uploadResult?.publicId || "",
                    hash: uploadResult?.hash || "",
                });
                handleProfileChange("avatar", avatarUrl);
                setSuccessMessage(
                    uploadResult?.duplicate
                        ? "Duplicate image detected — reused your existing avatar! Click Save to persist."
                        : "Avatar uploaded successfully. Click Save to persist your profile."
                );
                setTimeout(() => setSuccessMessage(""), 4000);
            }
        } catch (err) {
            setErrorMessage(typeof err === "string" ? err : "Failed to upload avatar image.");
        } finally {
            setAvatarUploading(false);
        }
    };

    const handleReuseAvatarVersion = async (item) => {
        if (!item?._id) {
            handleProfileChange("avatar", item?.url || "");
            return;
        }
        setErrorMessage("");
        setSuccessMessage("");
        try {
            setSaving(true);
            const updatedUser = await dispatch(restoreAvatarVersion(item._id)).unwrap();
            const p = updatedUser?.profile || {};
            handleProfileChange("avatar", p.avatar || item.url);
            handleProfileChange("avatarHistory", Array.isArray(p.avatarHistory) ? p.avatarHistory : profileData.avatarHistory);
            setBaselineProfile((prev) => ({
                ...prev,
                avatar: p.avatar || item.url,
                avatarHistory: Array.isArray(p.avatarHistory) ? p.avatarHistory : prev.avatarHistory,
            }));
            setSuccessMessage("Previous avatar restored!");
            setTimeout(() => setSuccessMessage(""), 3500);
        } catch (err) {
            setErrorMessage(typeof err === "string" ? err : "Failed to restore avatar.");
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteAvatarVersion = async (versionId) => {
        setErrorMessage("");
        setSuccessMessage("");
        try {
            setSaving(true);
            const updatedUser = await dispatch(deleteAvatarVersion(versionId)).unwrap();
            const p = updatedUser?.profile || {};
            const nextHistory = Array.isArray(p.avatarHistory) ? p.avatarHistory : [];
            handleProfileChange("avatar", p.avatar ?? "");
            handleProfileChange("avatarHistory", nextHistory);
            setBaselineProfile((prev) => ({
                ...prev,
                avatar: p.avatar ?? "",
                avatarHistory: nextHistory,
            }));
            setSuccessMessage("Avatar version removed from history.");
            setTimeout(() => setSuccessMessage(""), 3500);
        } catch (err) {
            setErrorMessage(typeof err === "string" ? err : "Failed to remove avatar version.");
        } finally {
            setSaving(false);
        }
    };

    // Privacy toggles handler
    const handlePrivacyToggle = async (key, isVisibilityField = false) => {
        let updated;
        if (isVisibilityField) {
            const currentPv = privacyData.profileVisibility || {};
            const nextVal = currentPv[key] !== undefined ? !currentPv[key] : false;
            const nextPv = {
                ...currentPv,
                [key]: nextVal,
            };
            updated = {
                ...privacyData,
                profileVisibility: nextPv,
            };
            if (key === "email") {
                updated.showEmail = nextVal;
            }
            if (key === "phone") {
                updated.showPhone = nextVal;
            }
        } else {
            const nextVal = !privacyData[key];
            updated = {
                ...privacyData,
                [key]: nextVal,
            };
            if (key === "showEmail") {
                updated.profileVisibility = {
                    ...(updated.profileVisibility || {}),
                    email: nextVal,
                };
            }
            if (key === "showPhone") {
                updated.profileVisibility = {
                    ...(updated.profileVisibility || {}),
                    phone: nextVal,
                };
            }
        }

        setPrivacyData(updated);
        setErrorMessage("");
        setSuccessMessage("");
        try {
            await dispatch(updateSettings({ privacy: updated })).unwrap();
            setBaselinePrivacy(updated);
            setSuccessMessage("Privacy visibility updated and saved.");
            setTimeout(() => setSuccessMessage(""), 3500);
        } catch (err) {
            // Revert state on failure
            setPrivacyData(baselinePrivacy);
            setErrorMessage(typeof err === "string" ? err : "Failed to update privacy settings");
        }
    };

    // Save profile handler (Section 6)
    const handleSaveProfile = async (e) => {
        e?.preventDefault();
        setErrorMessage("");
        setSuccessMessage("");

        const trimmedFirstName = profileData.firstName?.trim();
        const trimmedLastName = profileData.lastName?.trim();

        if (!trimmedFirstName) {
            setErrorMessage("First name is required.");
            return;
        }

        if (!trimmedLastName) {
            setErrorMessage("Last name is required.");
            return;
        }

        const trimmedPhone = profileData.phone?.trim() || "";
        if (trimmedPhone && trimmedPhone.length < 10) {
            setErrorMessage("Phone number must be at least 10 digits.");
            return;
        }

        const payload = {
            firstName: trimmedFirstName,
            middleName: profileData.middleName?.trim() || "",
            lastName: trimmedLastName,
            phone: trimmedPhone,
            dateOfBirth: profileData.dateOfBirth || null,
            bio: profileData.bio?.trim() || "",
            website: profileData.website?.trim() || "",
            avatar: profileData.avatar || "",
            ...(pendingAvatarMeta ? { avatarMeta: pendingAvatarMeta } : {}),
            address: {
                street: profileData.street?.trim() || "",
                city: profileData.city?.trim() || "",
                state: profileData.state?.trim() || "",
                zipCode: profileData.zipCode?.trim() || "",
                country: profileData.country?.trim() || "",
            },
        };

        try {
            setSaving(true);
            const updatedUser = await dispatch(updateProfile(payload)).unwrap();
            const p = updatedUser?.profile || payload;
            const addr = p.address || payload.address;
            const freshP = {
                firstName: p.firstName || "",
                middleName: p.middleName || "",
                lastName: p.lastName || "",
                phone: p.phone || "",
                dateOfBirth: p.dateOfBirth ? String(p.dateOfBirth).split("T")[0] : "",
                bio: p.bio || "",
                website: p.website || "",
                avatar: p.avatar || "",
                avatarHistory: Array.isArray(p.avatarHistory) ? p.avatarHistory : (profileData.avatarHistory || []),
                street: addr.street || "",
                city: addr.city || "",
                state: addr.state || "",
                zipCode: addr.zipCode || "",
                country: addr.country || "",
            };
            setBaselineProfile(freshP);
            setProfileData(freshP);
            setSuccessMessage("Profile information saved successfully!");
            setTimeout(() => setSuccessMessage(""), 4000);
        } catch (err) {
            setErrorMessage(typeof err === "string" ? err : "Failed to update profile");
        } finally {
            setSaving(false);
        }
    };

    const handleCancelProfile = () => {
        setProfileData(baselineProfile);
        setErrorMessage("");
    };

    // Save organization handler (Section 9)
    const handleSaveOrganization = async (e) => {
        e?.preventDefault();
        setErrorMessage("");
        setSuccessMessage("");

        const trimmedName = orgData.businessName?.trim();
        const trimmedPhone = orgData.phone?.trim();
        const trimmedAddr = orgData.address?.trim();

        if (!trimmedName) {
            setErrorMessage("Organization / Business Name is required.");
            return;
        }
        if (!trimmedPhone) {
            setErrorMessage("Official Phone Number is required.");
            return;
        }
        if (!trimmedAddr) {
            setErrorMessage("Official Business Address is required.");
            return;
        }

        const payload = {
            personalInfo: {
                dateOfBirth: orgData.dateOfBirth || null,
            },
            businessInfo: {
                businessName: trimmedName,
                phone: trimmedPhone,
                address: trimmedAddr,
                website: orgData.website?.trim() || "",
                registrationNumber: orgData.registrationNumber?.trim() || "",
                taxId: orgData.taxId?.trim() || "",
            },
        };

        try {
            setSaving(true);
            const updatedUser = await dispatch(updateOrganizerProfile(payload)).unwrap();
            const savedOrg = updatedUser?.organizerProfile?.businessInfo || payload.businessInfo;
            const savedPi = updatedUser?.organizerProfile?.personalInfo || payload.personalInfo;
            const freshOrg = {
                businessName: savedOrg.businessName || "",
                registrationNumber: savedOrg.registrationNumber || "",
                taxId: savedOrg.taxId || "",
                phone: savedOrg.phone || "",
                address: savedOrg.address || "",
                website: savedOrg.website || "",
                dateOfBirth: savedPi?.dateOfBirth ? String(savedPi.dateOfBirth).split("T")[0] : "",
            };
            setBaselineOrg(freshOrg);
            setOrgData(freshOrg);
            setSuccessMessage("Organizer details saved successfully!");
            setTimeout(() => setSuccessMessage(""), 4000);
        } catch (err) {
            setErrorMessage(typeof err === "string" ? err : "Failed to update organizer profile");
        } finally {
            setSaving(false);
        }
    };

    const handleCancelOrg = () => {
        setOrgData(baselineOrg);
        setErrorMessage("");
    };

    // Organizer profile completion calculation (Section 9)
    const orgReqs = [
        Boolean(orgData.businessName?.trim()),
        Boolean(orgData.phone?.trim()),
        Boolean(orgData.address?.trim()),
    ];
    const orgCompletedCount = orgReqs.filter(Boolean).length;
    const orgCompletionPercent = Math.round((orgCompletedCount / orgReqs.length) * 100);

    const roleBadgeColors = {
        headAdmin: "bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800",
        admin: "bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800",
        organizer: "bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800",
        user: "bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800",
    };

    if (!isPublicView && location.pathname === "/profile/section") {
        return <Navigate to="/profile" replace />;
    }

    if (initialLoading && !isPublicView) {
        return (
            <div className="py-16 bg-gray-50 dark:bg-gray-900 flex-1 w-full flex items-center justify-center">
                <div className="text-center space-y-3">
                    <div className="w-10 h-10 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Loading your profile...</p>
                </div>
            </div>
        );
    }

    if (isPublicView) {
        if (publicLoading) {
            return (
                <div className="py-24 bg-gray-50 dark:bg-gray-900 flex-1 w-full flex items-center justify-center">
                    <div className="text-center space-y-3">
                        <div className="w-10 h-10 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Loading user profile...</p>
                    </div>
                </div>
            );
        }

        if (publicError || !publicUser) {
            return (
                <div className="py-16 bg-gray-50 dark:bg-gray-900 flex-1 w-full flex items-center justify-center px-4">
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-8 sm:p-12 text-center max-w-lg w-full shadow-xs">
                        <div className="w-16 h-16 bg-gray-100 dark:bg-gray-700 text-gray-400 dark:text-gray-300 rounded-full flex items-center justify-center mx-auto mb-4">
                            <AuthUserIcon size={28} />
                        </div>
                        <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-2">Profile Unavailable</h2>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
                            {publicError || "This user's profile is private, unavailable, or does not exist."}
                        </p>
                        <div className="flex justify-center gap-3">
                            <Link
                                to="/events"
                                className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-sm transition-colors"
                            >
                                Explore Events
                            </Link>
                            <Link
                                to="/"
                                className="px-5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 font-medium text-sm transition-colors"
                            >
                                Back to Home
                            </Link>
                        </div>
                    </div>
                </div>
            );
        }

        return (
            <div className="py-10 bg-gray-50 dark:bg-gray-900 flex-1 w-full">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                    {/* Unmistakable preview banner if viewing own public profile */}
                    {isOwnPublicProfile && (
                        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
                            <div className="flex items-center gap-3 text-center sm:text-left">
                                <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 shrink-0" aria-hidden="true">
                                    <ViewIcon size={20} />
                                </span>
                                <div>
                                    <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                                        Public Profile Preview
                                    </h3>
                                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                                        This is how your profile appears to others.
                                    </p>
                                </div>
                            </div>
                            <Link
                                to="/profile"
                                className="shrink-0 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-lg transition-colors shadow-xs"
                            >
                                Edit My Profile
                            </Link>
                        </div>
                    )}

                    {/* Breadcrumbs */}
                    <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                        <Link to="/" className="hover:text-teal-600 dark:hover:text-teal-400">Home</Link>
                        <span>/</span>
                        <span className="text-gray-900 dark:text-gray-100 font-medium">Public Profile</span>
                    </div>

                    {/* Header Card */}
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs p-6 sm:p-8">
                        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
                            {publicUser.profile?.avatar ? (
                                <img
                                    src={publicUser.profile.avatar}
                                    alt={`${publicUser.profile.firstName || "User"}'s avatar`}
                                    className="w-24 h-24 rounded-full object-cover ring-4 ring-teal-50 dark:ring-teal-900/40 shadow-md"
                                />
                            ) : (
                                <div className="w-24 h-24 rounded-full bg-linear-to-tr from-teal-500 to-indigo-600 text-white text-3xl font-bold flex items-center justify-center shadow-md">
                                    {(publicUser.profile?.firstName || publicUser.userId || "U").charAt(0).toUpperCase()}
                                </div>
                            )}

                            <div className="flex-1 space-y-2">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div>
                                        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                                            {`${publicUser.profile?.firstName || ""} ${publicUser.profile?.lastName || ""}`.trim() || publicUser.userId}
                                        </h1>
                                        <p className="text-sm text-gray-500 dark:text-gray-400">@{publicUser.userId}</p>
                                    </div>
                                    <div>
                                        <span className={`inline-block px-3 py-0.5 text-xs font-semibold rounded-full border ${
                                            publicUser.role === "organizer"
                                                ? "bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800"
                                                : "bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800"
                                        }`}>
                                            {publicUser.role === "organizer" ? "Event Organizer" : "Community Member"}
                                        </span>
                                    </div>
                                </div>

                                {publicUser.profile?.bio && (
                                    <p className="text-sm text-gray-700 dark:text-gray-300 max-w-2xl pt-1 leading-relaxed wrap-break-word">
                                        {publicUser.profile.bio}
                                    </p>
                                )}

                                {/* Location, Website, Join Date */}
                                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 pt-3 text-xs text-gray-600 dark:text-gray-400">
                                    {(publicUser.profile?.address?.city || publicUser.profile?.address?.country) && (
                                        <div className="flex items-center gap-1.5">
                                            <LocationIcon size={14} className="shrink-0 text-gray-400" />
                                            <span>
                                                {[
                                                    publicUser.profile.address.city,
                                                    publicUser.profile.address.state,
                                                    publicUser.profile.address.country,
                                                ].filter(Boolean).join(", ")}
                                            </span>
                                        </div>
                                    )}
                                    {publicUser.profile?.website && (
                                        <div className="flex items-center gap-1.5">
                                            <LinkIcon size={14} className="shrink-0 text-gray-400" />
                                            <a
                                                href={publicUser.profile.website}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-teal-600 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 hover:underline"
                                            >
                                                {publicUser.profile.website.replace(/^https?:\/\//, "")}
                                            </a>
                                        </div>
                                    )}
                                    {publicUser.createdAt && (
                                        <div className="flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
                                            <CalendarOutlineIcon size={14} className="shrink-0" />
                                            <span>Member since {formatDate(publicUser.createdAt)}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Public Contact Details (rendered ONLY if allowed by user's privacy settings) */}
                        {(publicUser.email || publicUser.profile?.phone) && (
                            <div className="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700 flex flex-wrap gap-6 text-sm">
                                {publicUser.email && (
                                    <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                                        <MailIcon size={16} className="text-gray-400 shrink-0" />
                                        <span>{publicUser.email}</span>
                                    </div>
                                )}
                                {publicUser.profile?.phone && (
                                    <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                                        <PhoneIcon size={16} className="text-gray-400 shrink-0" />
                                        <span>{publicUser.profile.phone}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Organizer Section (if role === organizer and organizerProfile exists) */}
                    {publicUser.role === "organizer" && publicUser.organizerProfile && (
                        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs p-6 sm:p-8 space-y-6">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Organization &amp; Hosting Information</h2>
                                <p className="text-sm text-gray-500 dark:text-gray-400">Official business and hosting profile details</p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                {publicUser.organizerProfile.businessInfo?.businessName && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-1">
                                            Business Name
                                        </span>
                                        <p className="font-semibold text-gray-900 dark:text-gray-100">
                                            {publicUser.organizerProfile.businessInfo.businessName}
                                        </p>
                                    </div>
                                )}

                                {publicUser.organizerProfile.businessInfo?.businessType && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-1">
                                            Business Type
                                        </span>
                                        <p className="font-medium text-gray-900 dark:text-gray-100">
                                            {publicUser.organizerProfile.businessInfo.businessType}
                                        </p>
                                    </div>
                                )}

                                {publicUser.organizerProfile.businessInfo?.website && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700 sm:col-span-2">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-1">
                                            Official Website
                                        </span>
                                        <a
                                            href={publicUser.organizerProfile.businessInfo.website}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="font-medium text-teal-600 dark:text-teal-400 hover:underline"
                                        >
                                            {publicUser.organizerProfile.businessInfo.website}
                                        </a>
                                    </div>
                                )}

                                {publicUser.organizerProfile.businessInfo?.address && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700 sm:col-span-2">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-1">
                                            Official Business Address
                                        </span>
                                        <p className="font-medium text-gray-900 dark:text-gray-100">
                                            {publicUser.organizerProfile.businessInfo.address}
                                        </p>
                                    </div>
                                )}

                                {publicUser.organizerProfile.businessInfo?.phone && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-1">
                                            Business Phone
                                        </span>
                                        <p className="font-medium text-gray-900 dark:text-gray-100">
                                            {publicUser.organizerProfile.businessInfo.phone}
                                        </p>
                                    </div>
                                )}

                                {publicUser.organizerProfile.businessInfo?.email && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-1">
                                            Business Email
                                        </span>
                                        <p className="font-medium text-gray-900 dark:text-gray-100">
                                            {publicUser.organizerProfile.businessInfo.email}
                                        </p>
                                    </div>
                                )}

                                {publicUser.organizerProfile.experience && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700 sm:col-span-2">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-1">
                                            Hosting Experience
                                        </span>
                                        <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                                            {publicUser.organizerProfile.experience}
                                        </p>
                                    </div>
                                )}

                                {publicUser.organizerProfile.eventTypes && publicUser.organizerProfile.eventTypes.length > 0 && (
                                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700 sm:col-span-2">
                                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide block font-semibold mb-2">
                                            Event Specialties
                                        </span>
                                        <div className="flex flex-wrap gap-2">
                                            {publicUser.organizerProfile.eventTypes.map((type, idx) => (
                                                <span
                                                    key={idx}
                                                    className="px-2.5 py-1 rounded-md bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 text-xs font-medium border border-purple-200 dark:border-purple-700"
                                                >
                                                    {type}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="py-10 bg-gray-50 dark:bg-gray-900 flex-1 w-full">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                {/* Header Card */}
                <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-xs p-6 sm:p-8">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                        {/* Avatar */}
                        {profileData.avatar ? (
                            <img
                                src={profileData.avatar}
                                alt="Profile Avatar"
                                className="w-24 h-24 rounded-full object-cover ring-4 ring-teal-50 dark:ring-teal-900/40 shadow-md"
                            />
                        ) : (
                            <div className="w-24 h-24 rounded-full bg-linear-to-tr from-teal-500 to-indigo-600 text-white text-3xl font-bold flex items-center justify-center shadow-md">
                                {profileData.firstName?.charAt(0) || authUser?.email?.charAt(0) || "U"}
                            </div>
                        )}

                        {/* User Info */}
                        <div className="flex-1 text-center sm:text-left space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                                    {profileData.firstName || profileData.lastName
                                        ? `${profileData.firstName} ${profileData.lastName}`.trim()
                                        : "Your Profile"}
                                </h1>
                                <span
                                    className={`inline-block px-3 py-0.5 text-xs font-semibold rounded-full border self-center sm:self-auto capitalize ${
                                        roleBadgeColors[userRole] || "bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-600"
                                    }`}
                                >
                                    {userRole}
                                </span>
                            </div>

                            <p className="text-sm text-gray-500 dark:text-gray-400">
                                {authUser?.email} {authUser?.userId && `• @${authUser.userId}`}
                            </p>

                            {profileData.bio && (
                                <p className="text-sm text-gray-700 dark:text-gray-300 max-w-2xl pt-1">
                                    {profileData.bio}
                                </p>
                            )}
                        </div>

                        {/* Header Actions */}
                        <div className="flex flex-wrap items-center gap-3">
                            <Tooltip content="View how your profile appears to other users" variant="default" placement="top">
                                <Link
                                    to={buildUserProfileUrl(authUser?.userId || authUser?._id)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/40 border border-teal-200 dark:border-teal-800 transition-colors shadow-xs"
                                    aria-label="View how your profile appears to other users"
                                >
                                    <ViewIcon size={16} className="shrink-0" />
                                    <span>View Public Profile</span>
                                </Link>
                            </Tooltip>
                            <Link
                                to="/settings"
                                className="px-4 py-2 text-sm font-medium rounded-lg text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                            >
                                Account Settings
                            </Link>
                        </div>
                    </div>

                    {/* Organizer Completion Bar (Section 9) */}
                    {isOrganizer && (
                        <div className="mt-8 pt-6 border-t border-gray-100 dark:border-gray-700">
                            <div className="flex items-center justify-between text-sm mb-2">
                                <span className="font-semibold text-gray-800 dark:text-gray-200">
                                    Organizer Profile Completion
                                </span>
                                <span className={`font-bold ${orgCompletionPercent === 100 ? "text-teal-600 dark:text-teal-400" : "text-amber-600 dark:text-amber-400"}`}>
                                    {orgCompletionPercent}% Completed
                                </span>
                            </div>
                            <div className="w-full bg-gray-100 dark:bg-gray-700 h-2.5 rounded-full overflow-hidden">
                                <div
                                    className={`h-full transition-all duration-500 ${
                                        orgCompletionPercent === 100 ? "bg-teal-500" : "bg-amber-500"
                                    }`}
                                    style={{ width: `${orgCompletionPercent}%` }}
                                />
                            </div>
                            {orgCompletionPercent < 100 && (
                                <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">
                                    Please ensure your Organization Name, Phone, and Address are filled out to unlock all event hosting and publishing features.
                                </p>
                            )}
                        </div>
                    )}
                </div>

                {/* Notifications & Feedback */}
                {successMessage && (
                    <div className="p-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 rounded-xl text-sm font-medium flex items-center justify-between shadow-xs">
                        <span>{successMessage}</span>
                        <button
                            type="button"
                            aria-label="Dismiss success notification"
                            onClick={() => setSuccessMessage("")}
                            className="text-teal-600 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-100 cursor-pointer"
                        >
                            <CloseIcon size={16} />
                        </button>
                    </div>
                )}
                {errorMessage && (
                    <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-xl text-sm font-medium flex items-center justify-between shadow-xs">
                        <span>{errorMessage}</span>
                        <button
                            type="button"
                            aria-label="Dismiss error notification"
                            onClick={() => setErrorMessage("")}
                            className="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-100 cursor-pointer"
                        >
                            <CloseIcon size={16} />
                        </button>
                    </div>
                )}

                {/* Tab Navigation */}
                <div className="flex overflow-x-auto border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-t-xl px-4 pt-2 shadow-xs">
                    <button
                        type="button"
                        onClick={() => handleTabChange("general")}
                        className={`py-3 px-4 text-sm font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            activeTab === "general"
                                ? "border-teal-600 text-teal-700 dark:text-teal-400 font-semibold"
                                : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                        }`}
                    >
                        Personal Details
                    </button>

                    {isOrganizer && (
                        <button
                            type="button"
                            onClick={() => handleTabChange("organizer")}
                            className={`py-3 px-4 text-sm font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                                activeTab === "organizer"
                                    ? "border-teal-600 text-teal-700 dark:text-teal-400 font-semibold"
                                    : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                            }`}
                        >
                            Organization Details
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => handleTabChange("privacy")}
                        className={`py-3 px-4 text-sm font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            activeTab === "privacy"
                                ? "border-teal-600 text-teal-700 dark:text-teal-400 font-semibold"
                                : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                        }`}
                    >
                        Privacy &amp; Visibility
                    </button>
                </div>

                {/* Tab 1: Personal Details */}
                {activeTab === "general" && (
                    <div id="general" data-section="general" className="bg-white dark:bg-gray-800 rounded-b-xl border border-gray-200 dark:border-gray-700 border-t-0 p-6 sm:p-8 space-y-6 shadow-xs">
                        <div>
                            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Personal Information</h2>
                            <p className="text-sm text-gray-500 dark:text-gray-400">
                                Update your profile picture, personal contact information, and public bio.
                            </p>
                        </div>

                        {/* Avatar Picker with real upload flow + version history */}
                        <div className="py-2 space-y-4">
                            <AvatarUpload
                                value={profileData.avatar}
                                onChange={handleAvatarSelect}
                                disabled={saving || avatarUploading}
                                helperText={avatarUploading ? "Uploading image..." : "PNG, JPG up to 5MB (duplicate uploads are auto-reused)"}
                            />
                            {Array.isArray(profileData.avatarHistory) && profileData.avatarHistory.length > 0 && (
                                <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 p-3.5">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                                            Avatar Version History ({profileData.avatarHistory.length})
                                        </span>
                                        <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                            Reuse or remove previous versions
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-3">
                                        {profileData.avatarHistory.map((item, idx) => {
                                            const isCurrent = item.url && item.url === profileData.avatar;
                                            return (
                                                <div
                                                    key={item._id || `${item.url}-${idx}`}
                                                    className={`flex items-center gap-2 rounded-lg border p-1.5 pr-2.5 bg-white dark:bg-gray-800 ${
                                                        isCurrent
                                                            ? "border-teal-500 ring-1 ring-teal-500/40"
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
                                                            <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-300">
                                                                Active
                                                            </span>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                disabled={saving || avatarUploading}
                                                                onClick={() => handleReuseAvatarVersion(item)}
                                                                className="text-left text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                                                            >
                                                                Use again
                                                            </button>
                                                        )}
                                                        {item._id && (
                                                            <button
                                                                type="button"
                                                                disabled={saving || avatarUploading}
                                                                onClick={() => handleDeleteAvatarVersion(item._id)}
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

                        {/* Name fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <Input
                                label="First Name"
                                value={profileData.firstName}
                                onChange={(val) => handleProfileChange("firstName", val)}
                                placeholder="e.g. Nilesh"
                                required
                            />
                            <Input
                                label="Middle Name"
                                value={profileData.middleName}
                                onChange={(val) => handleProfileChange("middleName", val)}
                                placeholder="Middle Name (Optional)"
                            />
                            <Input
                                label="Last Name"
                                value={profileData.lastName}
                                onChange={(val) => handleProfileChange("lastName", val)}
                                placeholder="e.g. Somani"
                                required
                            />
                        </div>

                        {/* Contact details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Phone Number"
                                type="tel"
                                value={profileData.phone}
                                onChange={(val) => handleProfileChange("phone", val)}
                                placeholder="+1 555-0199"
                            />
                            <Input
                                label="Website / Portfolio"
                                type="url"
                                value={profileData.website}
                                onChange={(val) => handleProfileChange("website", val)}
                                placeholder="https://example.com"
                            />
                            <div className="sm:col-span-2">
                                <DatePicker
                                    label="Date of Birth"
                                    value={profileData.dateOfBirth}
                                    onChange={(val) => handleProfileChange("dateOfBirth", val)}
                                    max={new Date().toISOString().split("T")[0]}
                                    placeholder="Select your date of birth"
                                />
                            </div>
                        </div>

                        {/* Bio */}
                        <div>
                            <Textarea
                                label="Personal Bio"
                                rows={3}
                                value={profileData.bio}
                                onChange={(val) => handleProfileChange("bio", val)}
                                placeholder="Tell fellow attendees and organizers about yourself..."
                            />
                        </div>

                        {/* Address */}
                        <div>
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">Address &amp; Location</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="sm:col-span-2">
                                    <Input
                                        label="Street Address"
                                        value={profileData.street}
                                        onChange={(val) => handleProfileChange("street", val)}
                                        placeholder="123 Main Street"
                                    />
                                </div>
                                <Input
                                    label="City"
                                    value={profileData.city}
                                    onChange={(val) => handleProfileChange("city", val)}
                                    placeholder="City"
                                />
                                <Input
                                    label="State / Province"
                                    value={profileData.state}
                                    onChange={(val) => handleProfileChange("state", val)}
                                    placeholder="State"
                                />
                                <Input
                                    label="Postal Code"
                                    value={profileData.zipCode}
                                    onChange={(val) => handleProfileChange("zipCode", val)}
                                    placeholder="ZIP or Postal Code"
                                />
                                <Input
                                    label="Country"
                                    value={profileData.country}
                                    onChange={(val) => handleProfileChange("country", val)}
                                    placeholder="Country"
                                />
                            </div>
                        </div>

                        {/* Action buttons: Save & Cancel */}
                        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                            {isProfileDirty && (
                                <button
                                    type="button"
                                    onClick={handleCancelProfile}
                                    disabled={saving || avatarUploading}
                                    className="px-5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 font-medium text-sm transition-colors cursor-pointer disabled:opacity-60"
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleSaveProfile}
                                disabled={saving || avatarUploading || !isProfileDirty}
                                className="px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-sm transition-colors cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {saving ? "Saving Changes..." : "Save Profile Details"}
                            </button>
                        </div>
                    </div>
                )}

                {/* Tab 2: Organization Details (Organizers Only) */}
                {activeTab === "organizer" && isOrganizer && (
                    <div id="organizer" data-section="organizer" className="bg-white dark:bg-gray-800 rounded-b-xl border border-gray-200 dark:border-gray-700 border-t-0 p-6 sm:p-8 space-y-6 shadow-xs">
                        <div>
                            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Organization Information</h2>
                            <p className="text-sm text-gray-500 dark:text-gray-400">
                                Manage verified business details required for hosting events and issuing invoices.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="sm:col-span-2">
                                <Input
                                    label="Organization / Business Name *"
                                    value={orgData.businessName}
                                    onChange={(val) => handleOrgChange("businessName", val)}
                                    placeholder="e.g. Acme Events LLC"
                                    required
                                />
                            </div>
                            <Input
                                label="Official Phone Number *"
                                type="tel"
                                value={orgData.phone}
                                onChange={(val) => handleOrgChange("phone", val)}
                                placeholder="+1 555-0123"
                                required
                            />
                            <Input
                                label="Official Website"
                                type="url"
                                value={orgData.website}
                                onChange={(val) => handleOrgChange("website", val)}
                                placeholder="https://acmeevents.com"
                            />
                            <Input
                                label="Business Registration Number"
                                value={orgData.registrationNumber}
                                onChange={(val) => handleOrgChange("registrationNumber", val)}
                                placeholder="REG-123456"
                            />
                            <Input
                                label="Tax ID / VAT Number"
                                value={orgData.taxId}
                                onChange={(val) => handleOrgChange("taxId", val)}
                                placeholder="TAX-78901"
                            />
                            <DatePicker
                                label="Organizer Date of Birth"
                                value={orgData.dateOfBirth}
                                onChange={(val) => handleOrgChange("dateOfBirth", val)}
                                max={new Date().toISOString().split("T")[0]}
                                placeholder="Select date of birth"
                                variant="settings"
                                accent="teal"
                            />
                            <div className="sm:col-span-2">
                                <Input
                                    label="Official Business Address *"
                                    value={orgData.address}
                                    onChange={(val) => handleOrgChange("address", val)}
                                    placeholder="Suite 400, 100 Tech Blvd, City, Country"
                                    required
                                />
                            </div>
                        </div>

                        <div className="pt-4 border-t border-gray-200 dark:border-gray-700">
                            <OrganizerVenuesManager />
                        </div>

                        {/* Action buttons: Save & Cancel */}
                        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                            {isOrgDirty && (
                                <button
                                    type="button"
                                    onClick={handleCancelOrg}
                                    disabled={saving}
                                    className="px-5 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 font-medium text-sm transition-colors cursor-pointer disabled:opacity-60"
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleSaveOrganization}
                                disabled={saving || !isOrgDirty}
                                className="px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-sm transition-colors cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {saving ? "Saving Organization..." : "Save Organization Details"}
                            </button>
                        </div>
                    </div>
                )}

                {/* Tab 3: Privacy & Visibility Controls */}
                {activeTab === "privacy" && (
                    <div id="privacy" data-section="privacy" className="bg-white dark:bg-gray-800 rounded-b-xl border border-gray-200 dark:border-gray-700 border-t-0 p-6 sm:p-8 space-y-8 shadow-xs">
                        <div>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Profile Privacy &amp; Visibility</h2>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                                        Control what information is visible to other attendees and event organizers.
                                    </p>
                                </div>
                                <Link
                                    to={buildUserProfileUrl(authUser?.userId || authUser?._id)}
                                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/40 text-teal-700 dark:text-teal-300 text-xs font-medium transition-colors self-start sm:self-auto shadow-xs"
                                >
                                    <ViewIcon size={15} className="shrink-0" />
                                    <span>Preview Public Profile</span>
                                </Link>
                            </div>
                        </div>

                        {/* Master Visibility Card */}
                        <div className="bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-xl p-5">
                            <div className="flex items-center justify-between gap-4">
                                <div className="min-w-0 flex-1">
                                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                        Public Profile Visibility
                                    </h3>
                                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                                        When enabled, your profile can be viewed by others at your public profile URL and on event attendee rosters. When disabled, your public profile is completely private (403).
                                    </p>
                                </div>
                                <Switch
                                    checked={privacyData.isProfilePublic}
                                    ariaLabel="Public Profile Visibility"
                                    onChange={() => handlePrivacyToggle("isProfilePublic", false)}
                                />
                            </div>
                        </div>

                        {/* Section 1: Basic Information */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-xs text-gray-500 dark:text-gray-400">
                                Basic Information
                            </h3>
                            <div className="border border-gray-200 dark:border-gray-700 rounded-xl divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                                <div className="p-4 flex items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Display Name</h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            Show your first and last name. If disabled, only your username (@{authUser?.userId}) is shown.
                                        </p>
                                    </div>
                                    <Switch
                                        checked={privacyData.profileVisibility?.displayName !== false}
                                        ariaLabel="Display Name"
                                        onChange={() => handlePrivacyToggle("displayName", true)}
                                    />
                                </div>

                                <div className="p-4 flex items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Profile Picture</h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            Display your uploaded avatar. If disabled, a default initials avatar is shown.
                                        </p>
                                    </div>
                                    <Switch
                                        checked={privacyData.profileVisibility?.avatar !== false}
                                        ariaLabel="Profile Picture"
                                        onChange={() => handlePrivacyToggle("avatar", true)}
                                    />
                                </div>

                                <div className="p-4 flex items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Personal Bio</h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            Display your biography text on your public profile.
                                        </p>
                                    </div>
                                    <Switch
                                        checked={privacyData.profileVisibility?.bio !== false}
                                        ariaLabel="Personal Bio"
                                        onChange={() => handlePrivacyToggle("bio", true)}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Section 2: Contact Information */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-xs text-gray-500 dark:text-gray-400">
                                Contact Information (Conservative Defaults)
                            </h3>
                            <div className="border border-gray-200 dark:border-gray-700 rounded-xl divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                                <div className="p-4 flex items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Email Address</h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            Show your registered email ({authUser?.email}) on your public profile.
                                        </p>
                                    </div>
                                    <Switch
                                        checked={Boolean(privacyData.profileVisibility?.email ?? privacyData.showEmail)}
                                        ariaLabel="Email Address"
                                        onChange={() => handlePrivacyToggle("email", true)}
                                    />
                                </div>

                                <div className="p-4 flex items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Phone Number</h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            Show your contact phone number on your public profile.
                                        </p>
                                    </div>
                                    <Switch
                                        checked={Boolean(privacyData.profileVisibility?.phone ?? privacyData.showPhone)}
                                        ariaLabel="Phone Number"
                                        onChange={() => handlePrivacyToggle("phone", true)}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Section 3: Personal Details */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-xs text-gray-500 dark:text-gray-400">
                                Personal Details &amp; Links
                            </h3>
                            <div className="border border-gray-200 dark:border-gray-700 rounded-xl divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                                <div className="p-4 flex items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Location (City, State, Country)</h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            Show your city and country. Street address and postal codes are always kept private.
                                        </p>
                                    </div>
                                    <Switch
                                        checked={privacyData.profileVisibility?.location !== false}
                                        ariaLabel="Location (City, State, Country)"
                                        onChange={() => handlePrivacyToggle("location", true)}
                                    />
                                </div>

                                <div className="p-4 flex items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Personal Website / Portfolio</h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            Display your website link on your public profile.
                                        </p>
                                    </div>
                                    <Switch
                                        checked={privacyData.profileVisibility?.website !== false}
                                        ariaLabel="Personal Website / Portfolio"
                                        onChange={() => handlePrivacyToggle("website", true)}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Section 4: Organizer Information (if organizer) */}
                        {isOrganizer && (
                            <div className="space-y-4">
                                <h3 className="text-sm font-bold uppercase tracking-wider text-xs text-gray-500 dark:text-gray-400">
                                    Organizer &amp; Business Information
                                </h3>
                                <div className="border border-gray-200 dark:border-gray-700 rounded-xl divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                                    <div className="p-4 flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Business / Organization Name</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Display your official business name on your public hosting profile.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={privacyData.profileVisibility?.businessName !== false}
                                            ariaLabel="Business / Organization Name"
                                            onChange={() => handlePrivacyToggle("businessName", true)}
                                        />
                                    </div>

                                    <div className="p-4 flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Hosting Experience / Bio</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Show your event hosting background and experience statement.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={privacyData.profileVisibility?.businessBio !== false}
                                            ariaLabel="Hosting Experience / Bio"
                                            onChange={() => handlePrivacyToggle("businessBio", true)}
                                        />
                                    </div>

                                    <div className="p-4 flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Official Website</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Display your organization website URL.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={privacyData.profileVisibility?.businessWebsite !== false}
                                            ariaLabel="Official Website"
                                            onChange={() => handlePrivacyToggle("businessWebsite", true)}
                                        />
                                    </div>

                                    <div className="p-4 flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Official Business Address</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Display your public business address on your organizer profile.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={privacyData.profileVisibility?.businessLocation !== false}
                                            ariaLabel="Official Business Address"
                                            onChange={() => handlePrivacyToggle("businessLocation", true)}
                                        />
                                    </div>

                                    <div className="p-4 flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Official Business Email</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Allow attendees to see your official organization contact email.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={Boolean(privacyData.profileVisibility?.businessEmail)}
                                            ariaLabel="Official Business Email"
                                            onChange={() => handlePrivacyToggle("businessEmail", true)}
                                        />
                                    </div>

                                    <div className="p-4 flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Official Business Phone</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Allow attendees to see your official organization contact phone.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={Boolean(privacyData.profileVisibility?.businessPhone)}
                                            ariaLabel="Official Business Phone"
                                            onChange={() => handlePrivacyToggle("businessPhone", true)}
                                        />
                                    </div>

                                    <div className="p-4 flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Event Specialties</h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                Show the event types and formats you organize.
                                            </p>
                                        </div>
                                        <Switch
                                            checked={privacyData.profileVisibility?.eventTypes !== false}
                                            ariaLabel="Event Specialties"
                                            onChange={() => handlePrivacyToggle("eventTypes", true)}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="bg-teal-50 dark:bg-teal-950/40 border border-teal-100 dark:border-teal-800 rounded-lg p-4 text-xs text-teal-800 dark:text-teal-200">
                            <strong>Safe Privacy Guarantee:</strong> Sensitive credentials such as your password hash, two-factor secret tokens, active sessions, and payment tokens can never be made public under any circumstances.
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
