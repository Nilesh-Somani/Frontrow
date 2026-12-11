import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    fetchPermissions,
    updateUserRolePermission,
    updateAccountPermission,
} from "../store/admin/permissionsSlice";
import { getMe } from "../store/user/userSlice";
import { PERMISSION_DOMAINS } from "../utils/permissions";
import PermissionToggle from "../components/PermissionToggle";
import AdminShell from "../layouts/AdminShell";
import { SearchInput } from "../ui";
import { usePageTitle } from "../hooks/usePageTitle";

const ROLE_RANKS = {
    headAdmin: 3,
    admin: 2,
    organizer: 1,
    user: 0,
};

const SCOPE_TABS = [
    { id: "user", label: "User Role (Shared)" },
    { id: "organizers", label: "Organizers (Per Account)" },
    { id: "admins", label: "Admins (Per Account)" },
];

export default function AdminPermissionManagement() {
    usePageTitle("Permission Management");
    const dispatch = useDispatch();
    const currentUser = useSelector((state) => state.auth.user);
    const {
        userRole = { role: "user", permissions: {} },
        organizers = [],
        admins = [],
        domains: serverDomains = [],
        loading,
        saving,
        error,
    } = useSelector((state) => state.permissions || {});

    const domains = serverDomains.length > 0 ? serverDomains : PERMISSION_DOMAINS;

    /* ---------------- TAB & FILTER STATES ---------------- */
    const [activeScopeTab, setActiveScopeTab] = useState("user"); // user | organizers | admins
    const [activeDomainTab, setActiveDomainTab] = useState("all"); // all | domain.id
    const [permSearch, setPermSearch] = useState("");
    const [accountSearch, setAccountSearch] = useState("");
    const [selectedAccountId, setSelectedAccountId] = useState(null);
    const [feedback, setFeedback] = useState("");
    const [actionError, setActionError] = useState("");

    useEffect(() => {
        dispatch(fetchPermissions());
    }, [dispatch]);

    const currentRank = ROLE_RANKS[currentUser?.role] ?? 0;

    /* ---------------- ACCOUNT LIST FOR ACTIVE TAB ---------------- */
    const rawAccounts = useMemo(() => {
        if (activeScopeTab === "organizers") return organizers;
        if (activeScopeTab === "admins") return admins;
        return [];
    }, [activeScopeTab, organizers, admins]);

    const filteredAccounts = useMemo(() => {
        if (!accountSearch.trim()) return rawAccounts;
        const q = accountSearch.trim().toLowerCase();
        return rawAccounts.filter((acc) => {
            const fullName = `${acc.profile?.firstName || ""} ${acc.profile?.lastName || ""}`.toLowerCase();
            const business = (acc.organizerProfile?.businessInfo?.businessName || "").toLowerCase();
            return (
                fullName.includes(q) ||
                (acc.email || "").toLowerCase().includes(q) ||
                (acc.userId || "").toLowerCase().includes(q) ||
                business.includes(q)
            );
        });
    }, [rawAccounts, accountSearch]);

    const effectiveSelectedAccount = useMemo(() => {
        if (activeScopeTab === "user") return null;
        if (filteredAccounts.length === 0) return null;
        return (
            filteredAccounts.find((a) => a._id === selectedAccountId) ||
            filteredAccounts[0]
        );
    }, [activeScopeTab, filteredAccounts, selectedAccountId]);

    /* ---------------- PERMISSION EDITABILITY CHECKS ---------------- */
    const editRestrictionReason = useMemo(() => {
        if (activeScopeTab === "user") {
            if (currentUser?.role === "user") {
                return "You cannot modify permissions for your own role.";
            }
            return null;
        }

        if (!effectiveSelectedAccount) return null;

        if (String(effectiveSelectedAccount._id) === String(currentUser?._id)) {
            return "You cannot modify your own permissions. Permission management only applies to other accounts.";
        }

        const targetRank = ROLE_RANKS[effectiveSelectedAccount.role] ?? 0;
        if (currentUser?.role !== "headAdmin" && currentRank < targetRank) {
            return "You cannot modify permissions for an account with higher role authority.";
        }

        return null;
    }, [activeScopeTab, effectiveSelectedAccount, currentUser, currentRank]);

    const isReadOnly = Boolean(editRestrictionReason) || saving;

    const activePermissionsMap = useMemo(() => {
        if (activeScopeTab === "user") {
            return userRole?.permissions || {};
        }
        return effectiveSelectedAccount?.permissions || {};
    }, [activeScopeTab, userRole, effectiveSelectedAccount]);

    /* ---------------- FILTERED DOMAINS BY TAB & SEARCH ---------------- */
    const visibleDomains = useMemo(() => {
        const q = permSearch.trim().toLowerCase();
        return domains
            .filter((d) => activeDomainTab === "all" || (d.id || d.domain.toLowerCase()) === activeDomainTab)
            .map((d) => {
                if (!q) return d;
                const matchesDomain =
                    d.domain.toLowerCase().includes(q) ||
                    (d.description || "").toLowerCase().includes(q);
                if (matchesDomain) return d;
                const matchingKeys = (d.keys || []).filter(
                    (k) =>
                        k.label.toLowerCase().includes(q) ||
                        k.key.toLowerCase().includes(q)
                );
                if (matchingKeys.length === 0) return null;
                return { ...d, keys: matchingKeys };
            })
            .filter(Boolean);
    }, [domains, activeDomainTab, permSearch]);

    /* ---------------- HANDLERS ---------------- */
    const showSuccess = (msg) => {
        setActionError("");
        setFeedback(msg);
        setTimeout(() => setFeedback(""), 3000);
    };

    const showErr = (msg) => {
        setFeedback("");
        setActionError(msg);
        setTimeout(() => setActionError(""), 5000);
    };

    const handleTogglePermission = async (key) => {
        if (editRestrictionReason) {
            showErr(editRestrictionReason);
            return;
        }
        try {
            if (activeScopeTab === "user") {
                await dispatch(updateUserRolePermission({ key })).unwrap();
                showSuccess("Shared User role permission updated.");
            } else if (effectiveSelectedAccount) {
                await dispatch(
                    updateAccountPermission({
                        userId: effectiveSelectedAccount._id,
                        key,
                    })
                ).unwrap();
                showSuccess("Account permission updated.");
            }
            dispatch(getMe());
        } catch (err) {
            showErr(err || "Failed to update permission");
        }
    };

    const handleResetDefaults = async () => {
        if (editRestrictionReason) {
            showErr(editRestrictionReason);
            return;
        }
        try {
            if (activeScopeTab === "user") {
                await dispatch(updateUserRolePermission({ resetToDefault: true })).unwrap();
                showSuccess("Shared User role permissions reset to defaults.");
            } else if (effectiveSelectedAccount) {
                await dispatch(
                    updateAccountPermission({
                        userId: effectiveSelectedAccount._id,
                        resetToDefault: true,
                    })
                ).unwrap();
                showSuccess("Account permissions reset to defaults.");
            }
            dispatch(getMe());
        } catch (err) {
            showErr(err || "Failed to reset permissions");
        }
    };

    const countGranted = (permsObj = {}) =>
        Object.values(permsObj).filter(Boolean).length;

    if (loading && organizers.length === 0 && admins.length === 0) {
        return (
            <AdminShell>
                <p className="pt-20 text-center text-gray-600 dark:text-gray-400">
                    Loading permissions...
                </p>
            </AdminShell>
        );
    }

    return (
        <AdminShell>
            <main className="pb-16 bg-gray-50 dark:bg-gray-900 flex-1 py-6 lg:py-8 min-w-0">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                {/* Header */}
                <div className="flex flex-col gap-2">
                    <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
                        Permission Management
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Manage the shared permission configuration for all Users, and separate per-account permissions for Organizers and Admins.
                    </p>
                </div>

                {/* Head Admin Singleton Notice */}
                <div className="p-4 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-xl text-xs text-purple-900 dark:text-purple-200 leading-relaxed">
                    <strong>Head Admin Policy:</strong> Only one Head Admin account exists (initialized at server startup). Head Admin has full, unalterable permissions across all pages and APIs and does not appear in editable permissions.
                </div>

                {/* Feedback Banners */}
                {feedback && (
                    <div className="p-3 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 rounded-lg text-sm font-medium">
                        {feedback}
                    </div>
                )}
                {(actionError || error) && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-lg text-sm font-medium">
                        {actionError || error}
                    </div>
                )}

                {/* Primary Scope Tabs: User Role | Organizers | Admins */}
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-2 shadow-xs flex flex-wrap gap-2">
                    {SCOPE_TABS.map((tab) => {
                        const isActive = activeScopeTab === tab.id;
                        const badgeCount =
                            tab.id === "organizers"
                                ? organizers.length
                                : tab.id === "admins"
                                ? admins.length
                                : null;

                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                    setActiveScopeTab(tab.id);
                                    setAccountSearch("");
                                    setSelectedAccountId(null);
                                }}
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                                    isActive
                                        ? "bg-purple-600 text-white shadow-xs"
                                        : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/60"
                                }`}
                            >
                                <span>{tab.label}</span>
                                {badgeCount !== null && (
                                    <span
                                        className={`px-2 py-0.5 text-xs rounded-full ${
                                            isActive
                                                ? "bg-white/20 text-white"
                                                : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300"
                                        }`}
                                    >
                                        {badgeCount}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Main Workspace */}
                <div
                    className={`grid gap-6 ${
                        activeScopeTab === "user"
                            ? "grid-cols-1"
                            : "grid-cols-1 lg:grid-cols-12"
                    }`}
                >
                    {/* Account Selector Sidebar (Organizers & Admins tabs) */}
                    {activeScopeTab !== "user" && (
                        <aside className="lg:col-span-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-xs flex flex-col gap-4 self-start lg:sticky lg:top-20">
                            <div>
                                <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100 mb-2">
                                    {activeScopeTab === "organizers"
                                        ? "Select Organizer Account"
                                        : "Select Admin Account"}
                                </h2>
                                <SearchInput
                                    value={accountSearch}
                                    onChange={setAccountSearch}
                                    onClear={() => setAccountSearch("")}
                                    placeholder={
                                        activeScopeTab === "organizers"
                                            ? "Search organizer name, email..."
                                            : "Search admin name, email..."
                                    }
                                    variant="admin"
                                />
                            </div>

                            {filteredAccounts.length === 0 ? (
                                <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                                    No {activeScopeTab === "organizers" ? "organizer" : "admin"} accounts found.
                                </div>
                            ) : (
                                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                                    {filteredAccounts.map((acc) => {
                                        const isSelected = effectiveSelectedAccount?._id === acc._id;
                                        const isSelf = String(acc._id) === String(currentUser?._id);
                                        const grantedCount = countGranted(acc.permissions);

                                        return (
                                            <button
                                                key={acc._id}
                                                type="button"
                                                onClick={() => setSelectedAccountId(acc._id)}
                                                className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                                                    isSelected
                                                        ? "bg-purple-50 dark:bg-purple-950/40 border-purple-400 dark:border-purple-600 ring-1 ring-purple-300 dark:ring-purple-700"
                                                        : "bg-gray-50/60 dark:bg-gray-750/40 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700/50"
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="font-semibold text-sm text-gray-900 dark:text-gray-100 truncate">
                                                            {acc.profile?.firstName} {acc.profile?.lastName}
                                                            {isSelf && (
                                                                <span className="ml-2 text-[11px] font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/50 px-1.5 py-0.5 rounded-full">
                                                                    You
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                                            {acc.email}
                                                        </p>
                                                        {acc.organizerProfile?.businessInfo?.businessName && (
                                                            <p className="text-[11px] text-teal-700 dark:text-teal-300 truncate mt-0.5">
                                                                {acc.organizerProfile.businessInfo.businessName}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col items-end gap-1 shrink-0">
                                                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-200/80 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium capitalize">
                                                            {acc.role}
                                                        </span>
                                                        <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                                            {grantedCount} allowed
                                                        </span>
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </aside>
                    )}

                    {/* Permission Matrix Card */}
                    <section
                        className={`${
                            activeScopeTab === "user" ? "" : "lg:col-span-8"
                        } bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-6 shadow-xs space-y-6`}
                    >
                        {activeScopeTab !== "user" && !effectiveSelectedAccount ? (
                            <div className="py-16 text-center text-gray-500 dark:text-gray-400">
                                Select an account on the left to configure its permissions.
                            </div>
                        ) : (
                            <>
                                {/* Target Header */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-gray-700">
                                    <div>
                                        {activeScopeTab === "user" ? (
                                            <>
                                                <div className="flex items-center gap-3">
                                                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                                                        User Role (Shared)
                                                    </h2>
                                                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold">
                                                        Applies to all Users
                                                    </span>
                                                </div>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                    Every standard User account shares this single permission set ({countGranted(activePermissionsMap)} active).
                                                </p>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex items-center gap-3 flex-wrap">
                                                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                                                        {effectiveSelectedAccount.profile?.firstName}{" "}
                                                        {effectiveSelectedAccount.profile?.lastName}
                                                    </h2>
                                                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 font-semibold capitalize">
                                                        {effectiveSelectedAccount.role}
                                                    </span>
                                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                                        {countGranted(activePermissionsMap)} active
                                                    </span>
                                                </div>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                    {effectiveSelectedAccount.email} • ID: {effectiveSelectedAccount.userId}
                                                </p>
                                            </>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        disabled={isReadOnly}
                                        onClick={handleResetDefaults}
                                        className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
                                    >
                                        Reset to Defaults
                                    </button>
                                </div>

                                {/* Restriction Banner if Self or Insufficient Rank */}
                                {editRestrictionReason && (
                                    <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 rounded-lg text-xs font-medium">
                                        {editRestrictionReason}
                                    </div>
                                )}

                                {/* Domain Tabs + Search */}
                                <div className="space-y-3">
                                    <SearchInput
                                        value={permSearch}
                                        onChange={setPermSearch}
                                        onClear={() => setPermSearch("")}
                                        placeholder="Search permissions or domains..."
                                        variant="admin"
                                    />

                                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                                        <button
                                            type="button"
                                            onClick={() => setActiveDomainTab("all")}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                                                activeDomainTab === "all"
                                                    ? "bg-teal-600 text-white"
                                                    : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                                            }`}
                                        >
                                            All Domains ({domains.length})
                                        </button>
                                        {domains.map((dom) => {
                                            const domId = dom.id || dom.domain.toLowerCase();
                                            const isActive = activeDomainTab === domId;
                                            const domEnabled = (dom.keys || []).filter((k) =>
                                                Boolean(activePermissionsMap[k.key])
                                            ).length;

                                            return (
                                                <button
                                                    key={domId}
                                                    type="button"
                                                    onClick={() => setActiveDomainTab(domId)}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                                                        isActive
                                                            ? "bg-teal-600 text-white"
                                                            : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                                                    }`}
                                                >
                                                    <span>{dom.domain}</span>
                                                    <span
                                                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                                            isActive
                                                                ? "bg-white/20 text-white"
                                                                : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300"
                                                        }`}
                                                    >
                                                        {domEnabled}/{dom.keys.length}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Domain Cards */}
                                {visibleDomains.length === 0 ? (
                                    <div className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
                                        No permissions match your search.
                                    </div>
                                ) : (
                                    <div className="space-y-5">
                                        {visibleDomains.map((dom) => (
                                            <div
                                                key={dom.id || dom.domain}
                                                className="border border-gray-100 dark:border-gray-700/80 rounded-xl p-5 bg-gray-50/50 dark:bg-gray-750/30 space-y-4"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                                            {dom.domain}
                                                        </h3>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400">
                                                            {dom.description}
                                                        </p>
                                                    </div>
                                                    <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider shrink-0">
                                                        Domain
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    {dom.keys.map((k) => {
                                                        const isGranted = Boolean(activePermissionsMap[k.key]);

                                                        return (
                                                            <div
                                                                key={k.key}
                                                                className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-all ${
                                                                    isGranted
                                                                        ? "bg-purple-50/70 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200 shadow-2xs"
                                                                        : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"
                                                                }`}
                                                            >
                                                                <div className="min-w-0 flex-1">
                                                                    <p className="text-xs font-semibold truncate">
                                                                        {k.label}
                                                                    </p>
                                                                    <p className="text-[10px] font-mono text-gray-400 dark:text-gray-500 truncate mt-0.5">
                                                                        {k.key}
                                                                    </p>
                                                                </div>

                                                                <PermissionToggle
                                                                    size="md"
                                                                    checked={isGranted}
                                                                    disabled={isReadOnly}
                                                                    ariaLabel={k.label}
                                                                    onChange={() => handleTogglePermission(k.key)}
                                                                />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                </div>
            </div>
        </main>
        </AdminShell>
    );
}
