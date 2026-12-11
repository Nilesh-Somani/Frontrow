import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import FilterBar from "../components/FilterBar";
import AdminShell from "../layouts/AdminShell";
import { ConfirmDialog, Textarea } from "../ui";
import {
    fetchOrganizerApplications,
    approveOrganizer,
    rejectOrganizer,
} from "../store/admin/organizerApplicationsSlice";
import { reviewCategoryScope } from "../store/category/categorySlice";
import { usePageTitle } from "../hooks/usePageTitle";
import { hasPermission } from "../utils/permissions";
import { usePreferences } from "../hooks/usePreferences";

export default function AdminOrganizerApplications() {
    usePageTitle("Organizer Applications");
    const dispatch = useDispatch();
    const { formatDate } = usePreferences();

    const currentUser = useSelector((state) => state.auth.user);
    const canApproveOrganizers = hasPermission(currentUser, "organizers_approve");
    const canManageCategories = hasPermission(currentUser, "categories_manage");

    const { applications = [], loading, error } = useSelector(
        (state) => state.organizerApplications || {}
    );

    /* ---------------- FILTER STATES ---------------- */
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("pending");
    const [sortBy, setSortBy] = useState("newest");

    /* ---------------- REJECTION MODAL ---------------- */
    const [rejectUser, setRejectUser] = useState(null);
    const [rejectionMessage, setRejectionMessage] = useState("");

    /* ---------------- FETCH ---------------- */
    useEffect(() => {
        dispatch(fetchOrganizerApplications());
    }, [dispatch]);

    /* ---------------- FILTER + SORT ---------------- */
    const filteredApplications = useMemo(() => {
        let data = [...applications];

        if (search) {
            const q = search.toLowerCase();
            data = data.filter((u) => {
                const fullName = `${u.profile?.firstName || ""} ${u.profile?.lastName || ""}`.toLowerCase();
                return fullName.includes(q) || u.email?.toLowerCase().includes(q);
            });
        }

        if (status) {
            data = data.filter(
                (u) => u.organizerProfile?.status === status
            );
        }

        if (sortBy === "newest") {
            data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        }

        if (sortBy === "oldest") {
            data.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        }

        return data;
    }, [applications, search, status, sortBy]);

    /* ---------------- ACTIONS ---------------- */
    const handleApprove = (userId) => {
        dispatch(approveOrganizer({ userId }));
    };

    const handleReject = () => {
        if (!rejectionMessage.trim() || !rejectUser) return;

        dispatch(
            rejectOrganizer({
                userId: rejectUser._id,
                message: rejectionMessage,
            })
        );

        setRejectUser(null);
        setRejectionMessage("");
    };

    const handleReviewCustomCategory = async (categoryId, decision, scope = "organizer") => {
        await dispatch(reviewCategoryScope({ categoryId, decision, scope }));
        dispatch(fetchOrganizerApplications());
    };

    /* ---------------- STATES ---------------- */
    if (loading) {
        return (
            <AdminShell>
                <p className="pt-20 text-center text-gray-600 dark:text-gray-400">Loading applications...</p>
            </AdminShell>
        );
    }

    if (error) {
        return (
            <AdminShell>
                <p className="pt-20 text-center text-red-600 dark:text-red-400">
                    {error}
                </p>
            </AdminShell>
        );
    }

    return (
        <AdminShell>
            <main className="pb-16 py-6 lg:py-8 flex-1 min-w-0">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {/* Header */}
                    <div className="flex flex-col gap-4 mb-6">
                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
                            Organizer Applications
                        </h1>

                        <FilterBar
                            searchValue={search}
                            onSearchChange={setSearch}

                            sortValue={sortBy}
                            onSortChange={setSortBy}
                            sortOptions={[
                                { label: "Newest", value: "newest" },
                                { label: "Oldest", value: "oldest" },
                            ]}

                            statusValue={status}
                            onStatusChange={setStatus}
                            statusTabs={[
                                { label: "Pending", value: "pending" },
                                { label: "Approved", value: "approved" },
                                { label: "Rejected", value: "rejected" },
                            ]}
                        />
                    </div>

                    {/* Applications */}
                    {filteredApplications.length === 0 ? (
                        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-8 text-center text-gray-600 dark:text-gray-400">
                            No applications found.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {filteredApplications.map((u) => (
                                <div
                                    key={u._id}
                                    className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 shadow-xs"
                                >
                                    {/* Left */}
                                    <div>
                                        <p className="font-semibold text-gray-900 dark:text-gray-100">
                                            {u.profile?.firstName} {u.profile?.lastName}
                                        </p>

                                        <p className="text-sm text-gray-600 dark:text-gray-400">
                                            {u.email}
                                        </p>

                                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                            Business: {u.organizerProfile?.businessInfo?.businessName || u.organizerProfile?.organizationName || "—"}
                                        </p>

                                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                                            Applied on {formatDate(u.createdAt)}
                                        </p>

                                        {canManageCategories &&
                                            Array.isArray(u.customCategories) &&
                                            u.customCategories.filter((c) => c.approvalStatus === "pending").length > 0 && (
                                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                                    {u.customCategories
                                                        .filter((c) => c.approvalStatus === "pending")
                                                        .map((c) => (
                                                            <div
                                                                key={c._id}
                                                                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs"
                                                            >
                                                                <span className="font-semibold text-amber-800 dark:text-amber-200">
                                                                    Custom Category: {c.name}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleReviewCustomCategory(c._id, "approve_global")}
                                                                    className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
                                                                >
                                                                    Approve Globally
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleReviewCustomCategory(c._id, "keep_scoped", "organizer")}
                                                                    className="px-2 py-0.5 rounded bg-gray-600 hover:bg-gray-700 text-white font-medium cursor-pointer"
                                                                >
                                                                    Organizer Only
                                                                </button>
                                                            </div>
                                                        ))}
                                                </div>
                                            )}
                                    </div>

                                    {/* Right */}
                                    <div className="flex flex-wrap items-center gap-3">
                                        {canApproveOrganizers && u.organizerProfile?.status === "pending" && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => handleApprove(u._id)}
                                                    className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 cursor-pointer"
                                                >
                                                    Approve
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => setRejectUser(u)}
                                                    className="px-4 py-2 rounded-lg border border-red-600 dark:border-red-500 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer transition"
                                                >
                                                    Reject
                                                </button>
                                            </>
                                        )}

                                        {u.organizerProfile?.status !== "pending" && (
                                            <span className="px-4 py-2 rounded-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-750 text-gray-700 dark:text-gray-300 font-medium capitalize">
                                                Status: <strong>{u.organizerProfile?.status}</strong>
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>

            {/* ---------------- REJECTION MODAL ---------------- */}
            <ConfirmDialog
                isOpen={Boolean(rejectUser)}
                title="Reject Organizer Application?"
                message={
                    rejectUser
                        ? `Provide a reason for rejecting the application for ${rejectUser.profile?.firstName || ""} ${rejectUser.profile?.lastName || ""}.`
                        : "Provide a reason for rejecting this application."
                }
                variant="danger"
                confirmText="Reject Application"
                cancelText="Cancel"
                disabled={!rejectionMessage.trim()}
                onConfirm={handleReject}
                onCancel={() => {
                    setRejectUser(null);
                    setRejectionMessage("");
                }}
            >
                <Textarea
                    rows={3}
                    value={rejectionMessage}
                    onChange={(val) => setRejectionMessage(val)}
                    placeholder="Enter rejection reason..."
                />
            </ConfirmDialog>
        </AdminShell>
    );
}