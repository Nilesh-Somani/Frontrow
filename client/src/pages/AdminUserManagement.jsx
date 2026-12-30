import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import FilterBar from "../components/FilterBar";
import BulkActionBar from "../components/BulkActionBar";
import Pagination from "../components/Pagination";
import PermissionToggle from "../components/PermissionToggle";
import AdminShell from "../layouts/AdminShell";
import { resolveMediaUrl } from "../utils/mediaUrl";
import {
    fetchAllUsers,
    updateUserRole,
    toggleUserStatus,
    bulkUpdateUsers,
    createAdminAccount,
    fetchSuspensionAppeals,
    reviewSuspensionAppeal,
} from "../store/admin/adminUsersSlice";
import { checkEmailAvailability, checkUserIdAvailability } from "../store/auth/authSlice";
import {
    Form,
    Input,
    Textarea,
    Select,
    Checkbox,
    Modal,
    ConfirmDialog,
    Tooltip,
    PasswordStrengthMeter,
} from "../ui";
import { SkeletonTable } from "../ui/Skeleton";
import { usePageTitle } from "../hooks/usePageTitle";
import { usePreferences } from "../hooks/usePreferences";
import { useDataFilters } from "../hooks/useDataFilters";
import {
    hasPermission,
    PERMISSION_DOMAINS,
    DEFAULT_ROLE_PERMISSIONS,
    buildBaseFalse,
} from "../utils/permissions";
import { validateUsername, normalizeUsername } from "../utils/usernameValidation";

const ROLE_RANKS = {
    headAdmin: 3,
    admin: 2,
    organizer: 1,
    user: 0,
};

export default function AdminUserManagement() {
    usePageTitle("User Management");
    const dispatch = useDispatch();
    const { formatDate } = usePreferences();

    const currentUser = useSelector((state) => state.auth.user);
    const {
        users = [],
        pagination = { total: 0, page: 1, pageCount: 1, limit: 10 },
        appeals = [],
        appealCounts = { pending: 0, approved: 0, rejected: 0, total: 0 },
        appealsLoading = false,
        loading,
        error,
    } = useSelector((state) => state.adminUsers || {});

    const isHeadAdminUser = currentUser?.role === "headAdmin";

    /* ---------------- SHARED DATA FILTERS + BULK SELECTION ---------------- */
    const {
        search,
        debouncedSearch,
        filter: roleFilter,
        sortBy,
        status: statusTab,
        page,
        limit,
        selectedIds,
        selectedCount,
        setSearch,
        setFilter: setRoleFilter,
        setSortBy,
        setStatus: setStatusTab,
        setPage,
        setLimit,
        isSelected,
        toggleSelect,
        toggleSelectAll,
        areAllSelected,
        clearSelection,
    } = useDataFilters({
        initialStatus: "active",
        initialSort: "newest",
        initialLimit: 10,
    });

    const [actionFeedback, setActionFeedback] = useState("");
    const [actionError, setActionError] = useState("");
    const [pendingStatusUser, setPendingStatusUser] = useState(null);
    const [suspensionReason, setSuspensionReason] = useState("");
    const [pendingBulkAction, setPendingBulkAction] = useState(null);
    const [bulkSuspensionReason, setBulkSuspensionReason] = useState("");
    const [pendingRoleChange, setPendingRoleChange] = useState(null);
    const [reviewingAppeal, setReviewingAppeal] = useState(null);
    const [appealAdminNote, setAppealAdminNote] = useState("");
    const [actionLoading, setActionLoading] = useState(false);

    /* ---------------- HEAD ADMIN: CREATE ADMIN MODAL STATE ---------------- */
    const [showCreateAdminModal, setShowCreateAdminModal] = useState(false);
    const [createAdminForm, setCreateAdminForm] = useState({
        firstName: "",
        middleName: "",
        lastName: "",
        userId: "",
        email: "",
        password: "",
        role: "admin",
    });
    const [createAdminPerms, setCreateAdminPerms] = useState(() => buildBaseFalse());
    const [createAdminError, setCreateAdminError] = useState("");
    const [creatingAdmin, setCreatingAdmin] = useState(false);
    const [userIdCheck, setUserIdCheck] = useState({ status: "idle", reason: "" });
    const [emailCheck, setEmailCheck] = useState({ status: "idle" });

    /* ---------------- FETCH USERS & SUSPENSION APPEALS ---------------- */
    const buildQuery = () => ({
        page,
        limit,
        search: debouncedSearch.trim() || undefined,
        role: roleFilter || undefined,
        status: statusTab === "appeals" ? "deleted" : statusTab,
        sortBy,
    });

    useEffect(() => {
        if (statusTab !== "appeals") {
            dispatch(fetchAllUsers(buildQuery()));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatch, page, limit, debouncedSearch, roleFilter, statusTab, sortBy]);

    useEffect(() => {
        dispatch(fetchSuspensionAppeals());
    }, [dispatch]);

    /* ---------------- LIVE AVAILABILITY CHECKS IN CREATE ADMIN MODAL ---------------- */
    useEffect(() => {
        if (!showCreateAdminModal) return;
        const val = createAdminForm.userId;
        if (!val) return;
        const check = validateUsername(val);
        if (!check.isValid) return;

        const timer = setTimeout(async () => {
            setUserIdCheck({ status: "checking", reason: "" });
            const res = await dispatch(checkUserIdAvailability(check.normalized));
            const available = res.payload?.available === true || res.payload === true;
            setUserIdCheck({
                status: available ? "available" : "taken",
                reason: available ? "" : res.payload?.reason || "User ID is already taken",
            });
        }, 350);
        return () => clearTimeout(timer);
    }, [createAdminForm.userId, showCreateAdminModal, dispatch]);

    useEffect(() => {
        if (!showCreateAdminModal) return;
        const email = createAdminForm.email.trim().toLowerCase();
        if (!email || !email.includes("@") || !email.includes(".")) return;

        const timer = setTimeout(async () => {
            setEmailCheck({ status: "checking" });
            const res = await dispatch(checkEmailAvailability(email));
            setEmailCheck({ status: res.payload === true ? "available" : "taken" });
        }, 400);
        return () => clearTimeout(timer);
    }, [createAdminForm.email, showCreateAdminModal, dispatch]);

    const openCreateAdminModal = () => {
        setCreateAdminForm({
            firstName: "",
            middleName: "",
            lastName: "",
            userId: "",
            email: "",
            password: "",
            role: "admin",
        });
        setCreateAdminPerms(buildBaseFalse());
        setCreateAdminError("");
        setUserIdCheck({ status: "idle", reason: "" });
        setEmailCheck({ status: "idle" });
        setShowCreateAdminModal(true);
    };

    const handleCreateAdminSubmit = async (e) => {
        e.preventDefault();
        setCreateAdminError("");

        const usernameCheck = validateUsername(createAdminForm.userId);
        if (!usernameCheck.isValid) {
            setCreateAdminError(usernameCheck.error);
            return;
        }
        if (userIdCheck.status === "taken") {
            setCreateAdminError("User ID is already taken.");
            return;
        }
        if (emailCheck.status === "taken") {
            setCreateAdminError("Email is already registered.");
            return;
        }
        if (String(createAdminForm.password).length < 8) {
            setCreateAdminError("Password must be at least 8 characters long.");
            return;
        }

        setCreatingAdmin(true);
        try {
            await dispatch(
                createAdminAccount({
                    firstName: createAdminForm.firstName.trim(),
                    middleName: createAdminForm.middleName.trim() || undefined,
                    lastName: createAdminForm.lastName.trim(),
                    userId: usernameCheck.normalized || normalizeUsername(createAdminForm.userId),
                    email: createAdminForm.email.trim().toLowerCase(),
                    password: createAdminForm.password,
                    role: createAdminForm.role,
                    permissions: createAdminPerms,
                })
            ).unwrap();
            setShowCreateAdminModal(false);
            setActionFeedback(
                `${createAdminForm.role === "admin" ? "Admin" : "Sub-Admin"} account created successfully.`
            );
            setTimeout(() => setActionFeedback(""), 4000);
        } catch (err) {
            setCreateAdminError(typeof err === "string" ? err : "Failed to create admin account");
        } finally {
            setCreatingAdmin(false);
        }
    };

    /* ---------------- ACTIONS ---------------- */
    const handleRoleChangeConfirm = async () => {
        if (!pendingRoleChange) return;
        const { user, newRole } = pendingRoleChange;
        setActionFeedback("");
        setActionError("");
        setActionLoading(true);
        try {
            await dispatch(updateUserRole({ userId: user._id, role: newRole })).unwrap();
            setActionFeedback("User role updated successfully.");
            setTimeout(() => setActionFeedback(""), 4000);
            setPendingRoleChange(null);
        } catch (err) {
            setActionError(err || "Failed to update user role");
            setTimeout(() => setActionError(""), 5000);
        } finally {
            setActionLoading(false);
        }
    };

    const handleToggleStatusConfirm = async () => {
        if (!pendingStatusUser) return;
        const userId = pendingStatusUser._id;
        const isRestoring = pendingStatusUser.security?.accountDeleted;
        setActionFeedback("");
        setActionError("");
        setActionLoading(true);
        try {
            await dispatch(
                toggleUserStatus({
                    userId,
                    ...(isRestoring ? {} : { reason: suspensionReason.trim() || undefined }),
                })
            ).unwrap();
            setActionFeedback(
                isRestoring
                    ? "User account restored successfully."
                    : "User account suspended successfully."
            );
            setTimeout(() => setActionFeedback(""), 4000);
            setPendingStatusUser(null);
            setSuspensionReason("");
            dispatch(fetchSuspensionAppeals());
        } catch (err) {
            setActionError(err || "Failed to update user status");
            setTimeout(() => setActionError(""), 5000);
        } finally {
            setActionLoading(false);
        }
    };

    const currentRank = ROLE_RANKS[currentUser?.role] || 0;
    const canEditRole = hasPermission(currentUser, ["users_manage", "users_edit"]);
    const canDeleteOrSuspend = hasPermission(currentUser, "users_delete");

    const manageableUserIds = useMemo(
        () =>
            users
                .filter((u) => {
                    const isSelf = currentUser?._id === u._id;
                    const isHeadAdmin = u.role === "headAdmin";
                    const targetRank = ROLE_RANKS[u.role] ?? 0;
                    return !isSelf && !isHeadAdmin && targetRank < currentRank;
                })
                .map((u) => u._id),
        [users, currentUser?._id, currentRank]
    );

    const handleBulkUserConfirm = async () => {
        if (!pendingBulkAction || selectedCount === 0) return;
        setActionFeedback("");
        setActionError("");
        setActionLoading(true);
        try {
            const res = await dispatch(
                bulkUpdateUsers({
                    userIds: selectedIds,
                    action: pendingBulkAction,
                    ...(pendingBulkAction === "suspend"
                        ? { reason: bulkSuspensionReason.trim() || undefined }
                        : {}),
                })
            ).unwrap();
            clearSelection();
            setPendingBulkAction(null);
            setBulkSuspensionReason("");
            dispatch(fetchAllUsers(buildQuery()));
            dispatch(fetchSuspensionAppeals());
            setActionFeedback(
                `${res.updatedCount} user(s) ${pendingBulkAction === "suspend" ? "suspended" : "restored"} successfully.`
            );
            setTimeout(() => setActionFeedback(""), 4000);
        } catch (err) {
            setActionError(err || "Failed to update selected users");
            setTimeout(() => setActionError(""), 5000);
        } finally {
            setActionLoading(false);
        }
    };

    const handleAppealReview = async (action) => {
        if (!reviewingAppeal) return;
        setActionFeedback("");
        setActionError("");
        setActionLoading(true);
        try {
            await dispatch(
                reviewSuspensionAppeal({
                    userId: reviewingAppeal._id,
                    action,
                    adminNote: appealAdminNote.trim(),
                })
            ).unwrap();
            setActionFeedback(
                action === "approve"
                    ? "Appeal approved and user account restored."
                    : "Appeal rejected."
            );
            setTimeout(() => setActionFeedback(""), 4000);
            setReviewingAppeal(null);
            setAppealAdminNote("");
            dispatch(fetchSuspensionAppeals());
            if (statusTab !== "appeals") {
                dispatch(fetchAllUsers(buildQuery()));
            }
        } catch (err) {
            setActionError(err || "Failed to review appeal");
            setTimeout(() => setActionError(""), 5000);
        } finally {
            setActionLoading(false);
        }
    };

    const filteredAppeals = useMemo(() => {
        let list = [...appeals];
        if (roleFilter) {
            list = list.filter((u) => u.role === roleFilter);
        }
        if (debouncedSearch.trim()) {
            const q = debouncedSearch.trim().toLowerCase();
            list = list.filter((u) => {
                const fullName = `${u.profile?.firstName || ""} ${u.profile?.lastName || ""}`.toLowerCase();
                return (
                    fullName.includes(q) ||
                    (u.email || "").toLowerCase().includes(q) ||
                    (u.userId || "").toLowerCase().includes(q) ||
                    (u.security?.suspensionAppeal?.message || "").toLowerCase().includes(q)
                );
            });
        }
        return list;
    }, [appeals, roleFilter, debouncedSearch]);

    // Only Head Admin can assign Admin role
    const getAssignableRoles = () => {
        const roles = [
            { label: "User", value: "user", rank: 0 },
            { label: "Organizer", value: "organizer", rank: 1 },
            ...(isHeadAdminUser
                ? [{ label: "Admin", value: "admin", rank: 2 }]
                : []),
        ];
        return roles.filter((r) => r.rank < currentRank);
    };

    const assignableRoles = getAssignableRoles();

    const roleBadgeStyles = {
        headAdmin: "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60",
        admin: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60",
        organizer: "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60",
        user: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60",
    };

    const grantedCount = Object.values(createAdminPerms).filter(Boolean).length;

    return (
        <AdminShell>
            <div className="pb-16 bg-gray-50 dark:bg-gray-900 flex-1 py-6 lg:py-8 min-w-0">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex flex-col gap-1">
                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
                            User Management
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Oversee platform accounts, manage roles with strict hierarchical permissions, and manage suspension status.
                        </p>
                    </div>

                    {isHeadAdminUser && (
                        <button
                            type="button"
                            onClick={openCreateAdminModal}
                            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white text-sm font-semibold shadow-sm transition cursor-pointer shrink-0"
                        >
                            + Create Admin
                        </button>
                    )}
                </div>

                {/* Feedback notifications */}
                {actionFeedback && (
                    <div className="p-3 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 rounded-lg text-sm font-medium">
                        {actionFeedback}
                    </div>
                )}
                {(actionError || error) && (
                    <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-lg text-sm font-medium">
                        {actionError || error}
                    </div>
                )}

                {/* Pending Appeals Banner */}
                {appealCounts.pending > 0 && statusTab !== "appeals" && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30">
                        <div className="space-y-0.5">
                            <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                                {appealCounts.pending} Pending Suspension Appeal{appealCounts.pending === 1 ? "" : "s"}
                            </p>
                            <p className="text-xs text-amber-800 dark:text-amber-300">
                                Suspended users have submitted account recovery requests waiting for administrator review.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setStatusTab("appeals")}
                            className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                            Review Appeals ({appealCounts.pending})
                        </button>
                    </div>
                )}

                {/* Filter and search bar */}
                <FilterBar
                    searchValue={search}
                    onSearchChange={setSearch}
                    filterValue={roleFilter}
                    onFilterChange={setRoleFilter}
                    filterOptions={[
                        { label: "All Roles", value: "" },
                        { label: "Head Admin", value: "headAdmin" },
                        { label: "Admin", value: "admin" },
                        { label: "Organizer", value: "organizer" },
                        { label: "User", value: "user" },
                    ]}
                    sortValue={sortBy}
                    onSortChange={setSortBy}
                    sortOptions={[
                        { label: "Newest First", value: "newest" },
                        { label: "Oldest First", value: "oldest" },
                        { label: "Name (A-Z)", value: "name" },
                    ]}
                    statusValue={statusTab}
                    onStatusChange={setStatusTab}
                    statusTabs={[
                        { label: "Active", value: "active" },
                        { label: "Suspended / Deleted", value: "deleted" },
                        {
                            label:
                                appealCounts.pending > 0
                                    ? `Appeals (${appealCounts.pending})`
                                    : "Appeals",
                            value: "appeals",
                        },
                    ]}
                />

                {/* Bulk Selection & Actions Bar */}
                {statusTab !== "appeals" && canDeleteOrSuspend && manageableUserIds.length > 0 && (
                    <BulkActionBar
                        totalVisible={manageableUserIds.length}
                        selectedCount={selectedCount}
                        allSelected={areAllSelected(manageableUserIds)}
                        onToggleSelectAll={() => toggleSelectAll(manageableUserIds)}
                        onClearSelection={clearSelection}
                        selectAllLabel="Select manageable users on page"
                        actions={[
                            ...(statusTab !== "deleted"
                                ? [
                                      {
                                          label: "Suspend Selected",
                                          variant: "danger",
                                          onClick: () => {
                                              setBulkSuspensionReason("");
                                              setPendingBulkAction("suspend");
                                          },
                                      },
                                  ]
                                : []),
                            ...(statusTab === "deleted"
                                ? [
                                      {
                                          label: "Restore Selected",
                                          variant: "primary",
                                          onClick: () => setPendingBulkAction("restore"),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                )}

                {/* Appeals View OR User Table */}
                {statusTab === "appeals" ? (
                    appealsLoading && appeals.length === 0 ? (
                        <SkeletonTable rows={5} />
                    ) : filteredAppeals.length === 0 ? (
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-12 text-center text-gray-500 dark:text-gray-400 shadow-xs">
                            No suspension appeals found matching your filters.
                        </div>
                    ) : (
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden">
                            <div className="overflow-x-auto max-h-[72vh] overflow-y-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                        <tr>
                                            <th className="py-3 px-4 min-w-[220px]">User</th>
                                            <th className="py-3 px-3 min-w-[200px]">Suspension Reason</th>
                                            <th className="py-3 px-3 min-w-[260px]">Appeal Message</th>
                                            <th className="py-3 px-3 whitespace-nowrap">Appeal Status</th>
                                            <th className="py-3 px-3 whitespace-nowrap">Submitted</th>
                                            <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60 text-sm">
                                        {filteredAppeals.map((u) => {
                                            const appeal = u.security?.suspensionAppeal || {};
                                            const appealStatus = appeal.status || "none";
                                            const isSelf = currentUser?._id === u._id;
                                            const isHeadAdmin = u.role === "headAdmin";
                                            const targetRank = ROLE_RANKS[u.role] ?? 0;
                                            const canReview =
                                                canDeleteOrSuspend &&
                                                !isSelf &&
                                                !isHeadAdmin &&
                                                targetRank < currentRank;

                                            const badgeClass =
                                                appealStatus === "pending"
                                                    ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60"
                                                    : appealStatus === "approved"
                                                    ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                                                    : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60";

                                            return (
                                                <tr key={u._id} className="hover:bg-gray-50/80 dark:hover:bg-gray-700/30">
                                                    <td className="py-3 px-4 align-top">
                                                        <p className="font-semibold text-gray-900 dark:text-gray-100">
                                                            {u.profile?.firstName} {u.profile?.lastName}
                                                        </p>
                                                        <p className="text-xs text-gray-600 dark:text-gray-400">
                                                            {u.email}
                                                        </p>
                                                        <p className="text-[11px] font-mono text-gray-400 dark:text-gray-500">
                                                            @{u.userId} • {u.role}
                                                        </p>
                                                    </td>
                                                    <td className="py-3 px-3 align-top text-xs text-gray-700 dark:text-gray-300 max-w-xs">
                                                        {u.security?.suspensionReason || "Suspended by administrator"}
                                                    </td>
                                                    <td className="py-3 px-3 align-top text-xs text-gray-700 dark:text-gray-300 max-w-sm">
                                                        <p className="line-clamp-3">{appeal.message || "—"}</p>
                                                        {appeal.adminNote && (
                                                            <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400 italic">
                                                                Note: {appeal.adminNote}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="py-3 px-3 align-top whitespace-nowrap">
                                                        <span
                                                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${badgeClass}`}
                                                        >
                                                            {appealStatus}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-3 align-top text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                                                        {appeal.submittedAt ? formatDate(appeal.submittedAt) : "—"}
                                                    </td>
                                                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                                                        <button
                                                            type="button"
                                                            disabled={!canReview}
                                                            onClick={() => {
                                                                setAppealAdminNote(appeal.adminNote || "");
                                                                setReviewingAppeal(u);
                                                            }}
                                                            className="px-3 py-1.5 text-xs rounded-lg font-semibold border bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                        >
                                                            {appealStatus === "pending" ? "Review Appeal" : "View / Update"}
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )
                ) : loading && users.length === 0 ? (
                    <SkeletonTable rows={6} />
                ) : users.length === 0 ? (
                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-12 text-center text-gray-500 dark:text-gray-400 shadow-xs">
                        No users found matching your search or filter criteria.
                    </div>
                ) : (
                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xs overflow-hidden">
                        <div className="overflow-x-auto max-h-[72vh] overflow-y-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                    <tr>
                                        {canDeleteOrSuspend && (
                                            <th className="py-3 pl-4 pr-2 w-10">
                                                <Checkbox
                                                    checked={
                                                        manageableUserIds.length > 0 &&
                                                        areAllSelected(manageableUserIds)
                                                    }
                                                    disabled={manageableUserIds.length === 0}
                                                    onChange={() => toggleSelectAll(manageableUserIds)}
                                                    accent="purple"
                                                    aria-label="Select all manageable users on page"
                                                />
                                            </th>
                                        )}
                                        <th className="py-3 px-4 min-w-[240px]">User</th>
                                        <th className="py-3 px-3 min-w-[230px]">Role</th>
                                        <th className="py-3 px-3 whitespace-nowrap">Status</th>
                                        <th className="py-3 px-3 whitespace-nowrap">Joined</th>
                                        {canDeleteOrSuspend && (
                                            <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60 text-sm">
                                    {users.map((u) => {
                                        const isSelf = currentUser?._id === u._id;
                                        const isHeadAdmin = u.role === "headAdmin";
                                        const targetRank = ROLE_RANKS[u.role] ?? 0;
                                        const canManage = !isSelf && !isHeadAdmin && targetRank < currentRank;
                                        const avatarUrl = resolveMediaUrl(u.profile?.avatar);
                                        const isSuspended = Boolean(u.security?.accountDeleted);

                                        return (
                                            <tr
                                                key={u._id}
                                                className={`transition-colors ${
                                                    isSelf
                                                        ? "bg-purple-50/40 dark:bg-purple-950/15"
                                                        : isSelected(u._id)
                                                        ? "bg-purple-50/60 dark:bg-purple-950/25"
                                                        : "hover:bg-gray-50/80 dark:hover:bg-gray-700/30"
                                                }`}
                                            >
                                                {canDeleteOrSuspend && (
                                                    <td className="py-3 pl-4 pr-2 align-middle">
                                                        <Checkbox
                                                            checked={isSelected(u._id)}
                                                            disabled={!canManage}
                                                            onChange={() => toggleSelect(u._id)}
                                                            accent="purple"
                                                            aria-label={`Select ${u.email}`}
                                                        />
                                                    </td>
                                                )}

                                                {/* User (avatar + name + email + @userId) */}
                                                <td className="py-3 px-4 align-middle">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        {avatarUrl ? (
                                                            <img
                                                                src={avatarUrl}
                                                                alt={`${u.profile?.firstName || "User"} avatar`}
                                                                className="w-9 h-9 rounded-full object-cover ring-1 ring-gray-200 dark:ring-gray-700 shrink-0"
                                                            />
                                                        ) : (
                                                            <div className="w-9 h-9 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold flex items-center justify-center text-xs shrink-0">
                                                                {u.profile?.firstName?.charAt(0) || u.email?.charAt(0) || "U"}
                                                            </div>
                                                        )}

                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5">
                                                                <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                                    {u.profile?.firstName} {u.profile?.lastName}
                                                                </p>
                                                                {isSelf && (
                                                                    <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-900/40 px-1.5 py-0.5 rounded-full shrink-0">
                                                                        You
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-xs text-gray-600 dark:text-gray-400 truncate">
                                                                {u.email}
                                                            </p>
                                                            <p className="text-[11px] font-mono text-gray-400 dark:text-gray-500 truncate">
                                                                @{u.userId || u._id}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Role Badge + Inline Role Selector */}
                                                <td className="py-3 px-3 align-middle">
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold capitalize shrink-0 ${
                                                                roleBadgeStyles[u.role] ||
                                                                "bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600"
                                                            }`}
                                                        >
                                                            {u.role}
                                                        </span>

                                                        {canManage && canEditRole && assignableRoles.length > 0 ? (
                                                            <div className="w-32">
                                                                <Select
                                                                    value={u.role}
                                                                    onChange={(val) => {
                                                                        if (val !== u.role) {
                                                                            setPendingRoleChange({ user: u, newRole: val });
                                                                        }
                                                                    }}
                                                                    options={assignableRoles.map((r) => ({
                                                                        label: r.label,
                                                                        value: r.value,
                                                                    }))}
                                                                    variant="admin"
                                                                />
                                                            </div>
                                                        ) : (
                                                            <span className="text-[11px] text-gray-400 dark:text-gray-500 italic whitespace-nowrap">
                                                                {isSelf
                                                                    ? "Self locked"
                                                                    : isHeadAdmin
                                                                    ? "Head Admin locked"
                                                                    : !canEditRole
                                                                    ? "Edit restricted"
                                                                    : "Protected"}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Status Badge */}
                                                <td className="py-3 px-3 align-middle">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <span
                                                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                                                                isSuspended
                                                                    ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60"
                                                                    : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                                                            }`}
                                                        >
                                                            {isSuspended ? "Suspended" : "Active"}
                                                        </span>
                                                        {isSuspended && u.security?.suspensionReason && (
                                                            <p
                                                                className="text-[11px] text-gray-500 dark:text-gray-400 max-w-[180px] truncate"
                                                                data-tooltip={u.security.suspensionReason}
                                                                data-tooltip-variant="admin"
                                                                aria-label={u.security.suspensionReason}
                                                            >
                                                                {u.security.suspensionReason}
                                                            </p>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Joined Date */}
                                                <td className="py-3 px-3 align-middle text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                                                    {formatDate(u.createdAt)}
                                                </td>

                                                {/* Suspend / Activate Action */}
                                                {canDeleteOrSuspend && (
                                                    <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                                                        <Tooltip
                                                            content={
                                                                !canManage
                                                                    ? isSelf
                                                                        ? "Cannot modify your own account"
                                                                        : isHeadAdmin
                                                                        ? "Head Admin cannot be suspended"
                                                                        : "Insufficient authority to modify this role"
                                                                    : isSuspended
                                                                    ? "Activate User Account"
                                                                    : "Suspend User Account"
                                                            }
                                                            variant="admin"
                                                            placement="top"
                                                        >
                                                            <button
                                                                type="button"
                                                                disabled={!canManage}
                                                                onClick={() => {
                                                                    setSuspensionReason("");
                                                                    setPendingStatusUser(u);
                                                                }}
                                                                className={`px-3 py-1.5 text-xs rounded-lg font-semibold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none ${
                                                                    isSuspended
                                                                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                                                                        : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                                                                }`}
                                                            >
                                                                {isSuspended ? "Activate" : "Suspend"}
                                                            </button>
                                                        </Tooltip>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Server-Side Pagination */}
                {statusTab !== "appeals" && (
                    <Pagination
                        page={pagination.page}
                        totalPages={pagination.pageCount}
                        total={pagination.total}
                        limit={limit}
                        itemLabel="users"
                        onPageChange={setPage}
                        onLimitChange={setLimit}
                    />
                )}
            </div>

            {/* Bulk Suspend / Restore Confirmation Dialog */}
            <ConfirmDialog
                isOpen={Boolean(pendingBulkAction)}
                onClose={() => {
                    setPendingBulkAction(null);
                    setBulkSuspensionReason("");
                }}
                onConfirm={handleBulkUserConfirm}
                title={
                    pendingBulkAction === "suspend"
                        ? `Suspend ${selectedCount} Selected User(s)?`
                        : `Restore ${selectedCount} Selected User(s)?`
                }
                variant={pendingBulkAction === "suspend" ? "danger" : "confirmation"}
                confirmText={pendingBulkAction === "suspend" ? "Suspend Selected" : "Restore Selected"}
                cancelText="Cancel"
                loading={actionLoading}
                message={
                    pendingBulkAction === "suspend"
                        ? `You are about to suspend ${selectedCount} selected user account(s).`
                        : `You are about to restore ${selectedCount} selected user account(s).`
                }
            >
                {pendingBulkAction === "suspend" && (
                    <Textarea
                        label="Suspension Reason (optional)"
                        rows={3}
                        maxLength={500}
                        value={bulkSuspensionReason}
                        onChange={setBulkSuspensionReason}
                        placeholder="Provide a reason shown to affected users when they try to sign in..."
                    />
                )}
            </ConfirmDialog>

            {/* Modal: Create Admin / Sub-Admin (Head Admin Only) */}
            {isHeadAdminUser && (
                <Modal
                    isOpen={showCreateAdminModal}
                    onClose={() => !creatingAdmin && setShowCreateAdminModal(false)}
                    title="Create Admin Account"
                    subtitle="Only Head Admin can create administrative accounts. Only the permissions explicitly enabled below will apply."
                    maxWidth="max-w-2xl"
                    footer={
                        <div className="flex items-center justify-end gap-3 w-full">
                            <button
                                type="button"
                                disabled={creatingAdmin}
                                onClick={() => setShowCreateAdminModal(false)}
                                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                form="create-admin-form"
                                disabled={creatingAdmin}
                                className="px-5 py-2 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                            >
                                {creatingAdmin ? "Creating..." : "Create Account"}
                            </button>
                        </div>
                    }
                >
                    <Form id="create-admin-form" onSubmit={handleCreateAdminSubmit} className="space-y-5">
                        {createAdminError && (
                            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-medium">
                                {createAdminError}
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <Input
                                label="First Name"
                                required
                                value={createAdminForm.firstName}
                                onChange={(val) => setCreateAdminForm((p) => ({ ...p, firstName: val }))}
                                placeholder="First name"
                            />
                            <Input
                                label="Middle Name"
                                value={createAdminForm.middleName}
                                onChange={(val) => setCreateAdminForm((p) => ({ ...p, middleName: val }))}
                                placeholder="Optional"
                            />
                            <Input
                                label="Last Name"
                                required
                                value={createAdminForm.lastName}
                                onChange={(val) => setCreateAdminForm((p) => ({ ...p, lastName: val }))}
                                placeholder="Last name"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="User ID"
                                required
                                value={createAdminForm.userId}
                                onChange={(val) => {
                                    setCreateAdminForm((p) => ({ ...p, userId: val }));
                                    if (!val) {
                                        setUserIdCheck({ status: "idle", reason: "" });
                                    } else {
                                        const check = validateUsername(val);
                                        if (!check.isValid) {
                                            setUserIdCheck({ status: "invalid", reason: check.error });
                                        } else {
                                            setUserIdCheck({ status: "idle", reason: "" });
                                        }
                                    }
                                }}
                                placeholder="e.g. ops_subadmin"
                                error={userIdCheck.status === "invalid" || userIdCheck.status === "taken" ? userIdCheck.reason : ""}
                                rightElement={
                                    userIdCheck.status === "checking" ? (
                                        <span className="text-xs text-gray-400">Checking...</span>
                                    ) : userIdCheck.status === "available" ? (
                                        <span className="text-xs font-semibold text-emerald-600">✓ Available</span>
                                    ) : null
                                }
                                inputClassName="pr-24"
                            />
                            <Input
                                label="Email Address"
                                type="email"
                                required
                                value={createAdminForm.email}
                                onChange={(val) => {
                                    setCreateAdminForm((p) => ({ ...p, email: val }));
                                    setEmailCheck({ status: "idle" });
                                }}
                                placeholder="admin@frontrow.com"
                                error={emailCheck.status === "taken" ? "Email is already registered" : ""}
                                rightElement={
                                    emailCheck.status === "checking" ? (
                                        <span className="text-xs text-gray-400">Checking...</span>
                                    ) : emailCheck.status === "available" ? (
                                        <span className="text-xs font-semibold text-emerald-600">✓ Available</span>
                                    ) : null
                                }
                                inputClassName="pr-24"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                            <div>
                                <Input
                                    label="Initial Password"
                                    type="password"
                                    required
                                    minLength={8}
                                    value={createAdminForm.password}
                                    onChange={(val) => setCreateAdminForm((p) => ({ ...p, password: val }))}
                                    placeholder="Minimum 8 characters"
                                />
                                <div className="mt-2">
                                    <PasswordStrengthMeter
                                        password={createAdminForm.password}
                                        userInputs={[createAdminForm.userId, createAdminForm.email, createAdminForm.firstName]}
                                    />
                                </div>
                            </div>

                            <Select
                                label="Administrative Role"
                                required
                                value={createAdminForm.role}
                                onChange={(val) => setCreateAdminForm((p) => ({ ...p, role: val }))}
                                options={[
                                    { label: "Admin", value: "admin" },
                                ]}
                                variant="admin"
                            />
                        </div>

                        {/* Granular Permissions Picker */}
                        <div className="border-t border-gray-200 dark:border-gray-700 pt-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                        Granted Permissions ({grantedCount} active)
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        Only toggled permissions will be applicable to this account.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setCreateAdminPerms(buildBaseFalse())}
                                        className="px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer"
                                    >
                                        Clear All
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setCreateAdminPerms({
                                                ...(DEFAULT_ROLE_PERMISSIONS[createAdminForm.role] || buildBaseFalse()),
                                            })
                                        }
                                        className="px-2.5 py-1 text-xs font-medium rounded-lg border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 cursor-pointer"
                                    >
                                        Load Admin Defaults
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
                                {PERMISSION_DOMAINS.map((domain) => (
                                    <div
                                        key={domain.id}
                                        className="p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 space-y-2"
                                    >
                                        <p className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                                            {domain.domain}
                                        </p>
                                        <div className="space-y-1.5">
                                            {domain.keys.map((k) => (
                                                <div key={k.key} className="flex items-center justify-between gap-2 text-xs">
                                                    <span className="min-w-0 flex-1 text-gray-700 dark:text-gray-300">{k.label}</span>
                                                    <PermissionToggle
                                                        size="sm"
                                                        checked={Boolean(createAdminPerms[k.key])}
                                                        ariaLabel={k.label}
                                                        onChange={(nextVal) =>
                                                            setCreateAdminPerms((prev) => ({
                                                                ...prev,
                                                                [k.key]: nextVal,
                                                            }))
                                                        }
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Form>
                </Modal>
            )}

            {/* Confirmation Dialog for Role Change */}
            <ConfirmDialog
                isOpen={!!pendingRoleChange}
                onClose={() => setPendingRoleChange(null)}
                onConfirm={handleRoleChangeConfirm}
                title="Change User Role?"
                variant="warning"
                confirmText="Change Role"
                cancelText="Cancel"
                loading={actionLoading}
            >
                {pendingRoleChange && (
                    <div className="space-y-2">
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                            Are you sure you want to change the role for{" "}
                            <span className="font-semibold text-gray-900 dark:text-gray-100">
                                {pendingRoleChange.user.profile?.firstName} {pendingRoleChange.user.profile?.lastName}
                            </span>{" "}
                            ({pendingRoleChange.user.email}) to{" "}
                            <span className="font-semibold text-purple-700 dark:text-purple-400 capitalize">
                                {pendingRoleChange.newRole}
                            </span>
                            ?
                        </p>
                        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2 rounded border border-amber-200 dark:border-amber-800/60">
                            This will immediately alter their permission level and platform access.
                        </p>
                    </div>
                )}
            </ConfirmDialog>

            {/* Confirmation Dialog for Suspend / Restore */}
            <ConfirmDialog
                isOpen={!!pendingStatusUser}
                onClose={() => {
                    setPendingStatusUser(null);
                    setSuspensionReason("");
                }}
                onConfirm={handleToggleStatusConfirm}
                title={
                    pendingStatusUser?.security?.accountDeleted
                        ? "Restore User Account?"
                        : "Suspend User Account?"
                }
                variant={pendingStatusUser?.security?.accountDeleted ? "confirmation" : "danger"}
                confirmText={
                    pendingStatusUser?.security?.accountDeleted ? "Restore Account" : "Suspend Account"
                }
                cancelText="Cancel"
                loading={actionLoading}
            >
                {pendingStatusUser && (
                    <div className="space-y-3">
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                            {pendingStatusUser.security?.accountDeleted ? (
                                <>
                                    Are you sure you want to restore{" "}
                                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                                        {pendingStatusUser.profile?.firstName} {pendingStatusUser.profile?.lastName}
                                    </span>{" "}
                                    ({pendingStatusUser.email})? They will regain access to log in and use the platform.
                                </>
                            ) : (
                                <>
                                    Are you sure you want to suspend{" "}
                                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                                        {pendingStatusUser.profile?.firstName} {pendingStatusUser.profile?.lastName}
                                    </span>{" "}
                                    ({pendingStatusUser.email})? They will be immediately blocked from signing in.
                                </>
                            )}
                        </p>

                        {!pendingStatusUser.security?.accountDeleted && (
                            <Textarea
                                label="Suspension Reason (optional)"
                                rows={3}
                                maxLength={500}
                                value={suspensionReason}
                                onChange={setSuspensionReason}
                                placeholder="Provide a reason shown to the user and in recovery appeals..."
                            />
                        )}
                    </div>
                )}
            </ConfirmDialog>

            {/* Modal: Review Suspension Appeal */}
            <Modal
                isOpen={Boolean(reviewingAppeal)}
                onClose={() => {
                    if (!actionLoading) {
                        setReviewingAppeal(null);
                        setAppealAdminNote("");
                    }
                }}
                title="Review Suspension Appeal"
                subtitle={
                    reviewingAppeal
                        ? `${reviewingAppeal.profile?.firstName || ""} ${reviewingAppeal.profile?.lastName || ""} (${reviewingAppeal.email})`
                        : ""
                }
                maxWidth="max-w-lg"
                loading={actionLoading}
                footer={
                    reviewingAppeal && (
                        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 w-full">
                            <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => {
                                    setReviewingAppeal(null);
                                    setAppealAdminNote("");
                                }}
                                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => handleAppealReview("reject")}
                                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                            >
                                {actionLoading ? "Processing..." : "Reject"}
                            </button>
                            <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => handleAppealReview("approve")}
                                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition cursor-pointer disabled:opacity-50"
                            >
                                {actionLoading ? "Processing..." : "Approve & Restore"}
                            </button>
                        </div>
                    )
                }
            >
                {reviewingAppeal && (
                    <div className="space-y-4">
                        <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 space-y-1">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                                Original Suspension Reason
                            </p>
                            <p className="text-sm text-rose-950 dark:text-rose-100">
                                {reviewingAppeal.security?.suspensionReason || "Suspended by administrator"}
                            </p>
                            {reviewingAppeal.security?.suspendedAt && (
                                <p className="text-xs text-rose-700 dark:text-rose-300">
                                    Suspended on {formatDate(reviewingAppeal.security.suspendedAt)}
                                </p>
                            )}
                        </div>

                        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 space-y-1">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                User&apos;s Recovery Appeal
                            </p>
                            <p className="text-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap">
                                {reviewingAppeal.security?.suspensionAppeal?.message || "No appeal message provided."}
                            </p>
                            {reviewingAppeal.security?.suspensionAppeal?.submittedAt && (
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    Submitted on {formatDate(reviewingAppeal.security.suspensionAppeal.submittedAt)}
                                </p>
                            )}
                        </div>

                        <Textarea
                            label="Administrator Note (optional)"
                            rows={3}
                            maxLength={500}
                            value={appealAdminNote}
                            onChange={setAppealAdminNote}
                            placeholder="Add an optional note shared with the user..."
                        />
                    </div>
                )}
            </Modal>
        </div>
        </AdminShell>
    );
}
