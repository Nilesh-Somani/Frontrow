import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    fetchCategories,
    createCategory,
    reviewCategoryScope,
    updateCategory,
    deleteCategory,
} from "../../store/category/categorySlice";
import { ConfirmDialog, Form, Input, Modal, Textarea } from "../../ui";
import { AddIcon, DeleteIcon, EditIcon } from "../Icon";

/**
 * Admin Category Management Modal
 * Allows admins to moderate organizer-proposed custom categories AND manage/edit/archive past & global categories.
 */
export default function AdminCategoriesModal({ isOpen, onClose, onUpdated }) {
    const dispatch = useDispatch();
    const { categories = [], loading = false } = useSelector((state) => state.categories || {});

    const [activeTab, setActiveTab] = useState("pending");
    const [searchText, setSearchText] = useState("");
    const [creating, setCreating] = useState(false);
    const [newName, setNewName] = useState("");
    const [newDesc, setNewDesc] = useState("");
    const [editingCategory, setEditingCategory] = useState(null);
    const [editName, setEditName] = useState("");
    const [editDesc, setEditDesc] = useState("");
    const [categoryToDelete, setCategoryToDelete] = useState(null);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (!isOpen) return;
        dispatch(fetchCategories({ all: true, force: true }));
    }, [dispatch, isOpen]);

    const pendingCategories = useMemo(
        () => categories.filter((c) => c.approvalStatus === "pending"),
        [categories]
    );

    const filteredCategories = useMemo(() => {
        const base = activeTab === "pending" ? pendingCategories : categories;
        const q = searchText.trim().toLowerCase();
        if (!q) return base;
        return base.filter(
            (c) =>
                (c.name || "").toLowerCase().includes(q) ||
                (c.description || "").toLowerCase().includes(q) ||
                (c.scope || "").toLowerCase().includes(q)
        );
    }, [activeTab, pendingCategories, categories, searchText]);

    const notifyDone = (msg) => {
        setFeedback(msg);
        onUpdated?.();
        setTimeout(() => setFeedback(""), 3500);
    };

    const handleReview = async (categoryId, decision, scope = "organizer") => {
        setBusy(true);
        setError("");
        try {
            await dispatch(reviewCategoryScope({ categoryId, decision, scope })).unwrap();
            await dispatch(fetchCategories({ all: true, force: true }));
            notifyDone(
                decision === "approve_global"
                    ? "Category approved globally for all organizers."
                    : "Category kept scoped privately."
            );
        } catch (err) {
            setError(typeof err === "string" ? err : "Failed to review category");
        } finally {
            setBusy(false);
        }
    };

    const handleCreateGlobal = async (e) => {
        e?.preventDefault();
        if (!newName.trim()) {
            setError("Category name is required.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            await dispatch(
                createCategory({
                    name: newName.trim(),
                    description: newDesc.trim(),
                    scope: "global",
                })
            ).unwrap();
            await dispatch(fetchCategories({ all: true, force: true }));
            setNewName("");
            setNewDesc("");
            setCreating(false);
            notifyDone("Global category created successfully.");
        } catch (err) {
            setError(typeof err === "string" ? err : "Failed to create category");
        } finally {
            setBusy(false);
        }
    };

    const handleSaveEdit = async (e) => {
        e?.preventDefault();
        if (!editingCategory || !editName.trim()) {
            setError("Category name cannot be empty.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            await dispatch(
                updateCategory({
                    categoryId: editingCategory._id,
                    payload: {
                        name: editName.trim(),
                        description: editDesc.trim(),
                    },
                })
            ).unwrap();
            await dispatch(fetchCategories({ all: true, force: true }));
            setEditingCategory(null);
            notifyDone("Category updated successfully.");
        } catch (err) {
            setError(typeof err === "string" ? err : "Failed to update category");
        } finally {
            setBusy(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!categoryToDelete) return;
        setBusy(true);
        setError("");
        try {
            await dispatch(deleteCategory(categoryToDelete._id)).unwrap();
            setCategoryToDelete(null);
            await dispatch(fetchCategories({ all: true, force: true }));
            notifyDone("Category archived cleanly.");
        } catch (err) {
            setError(typeof err === "string" ? err : "Failed to archive category");
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={onClose}
                title="Category Management"
                subtitle="Moderate organizer-submitted categories and edit or archive existing categories."
                maxWidth="max-w-3xl"
            >
                <div className="space-y-4">
                    {feedback && (
                        <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-medium text-teal-800 dark:text-teal-200">
                            {feedback}
                        </div>
                    )}
                    {error && (
                        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300">
                            {error}
                        </div>
                    )}

                    {/* Top Controls: Tabs + Add Global */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 dark:border-gray-700 pb-3">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setActiveTab("pending")}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                    activeTab === "pending"
                                        ? "bg-amber-600 text-white"
                                        : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600"
                                }`}
                            >
                                Proposed by Organizers ({pendingCategories.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab("all")}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                    activeTab === "all"
                                        ? "bg-purple-600 text-white"
                                        : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600"
                                }`}
                            >
                                All &amp; Past Categories ({categories.length})
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setCreating((v) => !v);
                                setError("");
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                        >
                            <AddIcon size={14} />
                            New Global Category
                        </button>
                    </div>

                    {/* Inline Create Global Category Form */}
                    {creating && (
                        <Form
                            onSubmit={handleCreateGlobal}
                            className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 space-y-3"
                        >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <Input
                                    label="Category Name *"
                                    required
                                    value={newName}
                                    onChange={(val) => setNewName(val)}
                                    placeholder="e.g. Esports, Comedy, AI Summits"
                                />
                                <Input
                                    label="Short Description"
                                    value={newDesc}
                                    onChange={(val) => setNewDesc(val)}
                                    placeholder="Single-type category summary"
                                />
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCreating(false)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-medium text-gray-700 dark:text-gray-300 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={busy}
                                    className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    Create Category
                                </button>
                            </div>
                        </Form>
                    )}

                    {/* Search */}
                    <Input
                        placeholder="Search categories by name, description, or scope..."
                        value={searchText}
                        onChange={(val) => setSearchText(val)}
                    />

                    {/* Category List */}
                    <div className="max-h-80 overflow-y-auto divide-y divide-gray-200 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl">
                        {loading ? (
                            <p className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                                Loading categories...
                            </p>
                        ) : filteredCategories.length === 0 ? (
                            <p className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                                {activeTab === "pending"
                                    ? "No pending organizer category proposals."
                                    : "No categories found."}
                            </p>
                        ) : (
                            filteredCategories.map((cat) => (
                                <div
                                    key={cat._id}
                                    className="p-3.5 bg-white dark:bg-gray-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                                >
                                    {editingCategory?._id === cat._id ? (
                                        <Form onSubmit={handleSaveEdit} className="w-full space-y-2">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                <Input
                                                    value={editName}
                                                    onChange={(val) => setEditName(val)}
                                                    placeholder="Category name"
                                                    required
                                                />
                                                <Input
                                                    value={editDesc}
                                                    onChange={(val) => setEditDesc(val)}
                                                    placeholder="Description"
                                                />
                                            </div>
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setEditingCategory(null)}
                                                    className="px-2.5 py-1 text-xs rounded border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 cursor-pointer"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="submit"
                                                    disabled={busy}
                                                    className="px-3 py-1 text-xs rounded bg-purple-600 text-white font-medium cursor-pointer"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </Form>
                                    ) : (
                                        <>
                                            <div className="space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-semibold text-sm text-gray-900 dark:text-gray-100">
                                                        {cat.name}
                                                    </span>
                                                    <span
                                                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                                                            cat.scope === "global"
                                                                ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300"
                                                                : "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300"
                                                        }`}
                                                    >
                                                        {cat.scope || "global"}
                                                    </span>
                                                    <span
                                                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                                                            cat.approvalStatus === "pending"
                                                                ? "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                                                                : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                                                        }`}
                                                    >
                                                        {cat.approvalStatus || "approved"}
                                                    </span>
                                                </div>
                                                {cat.description && (
                                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                                        {cat.description}
                                                    </p>
                                                )}
                                                <p className="text-[11px] text-gray-400 dark:text-gray-500">
                                                    Events: {cat.eventCount || 0} • Bookings: {cat.bookingsCount || 0}
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2">
                                                {(cat.approvalStatus === "pending" || cat.scope !== "global") && (
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() => handleReview(cat._id, "approve_global")}
                                                        className="px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                                                    >
                                                        Approve Globally
                                                    </button>
                                                )}
                                                {cat.approvalStatus === "pending" && (
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() =>
                                                            handleReview(cat._id, "keep_scoped", cat.scope || "organizer")
                                                        }
                                                        className="px-2.5 py-1 rounded-md text-xs font-medium bg-gray-600 hover:bg-gray-700 text-white cursor-pointer disabled:opacity-50"
                                                    >
                                                        Keep Scoped
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => {
                                                        setEditingCategory(cat);
                                                        setEditName(cat.name || "");
                                                        setEditDesc(cat.description || "");
                                                    }}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
                                                >
                                                    <EditIcon size={12} />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => setCategoryToDelete(cat)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                                >
                                                    <DeleteIcon size={12} />
                                                    Archive
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={!!categoryToDelete}
                onClose={() => setCategoryToDelete(null)}
                onConfirm={handleConfirmDelete}
                title="Archive Category?"
                message={`Archive "${categoryToDelete?.name || ""}"? Past events keep their historical category reference while preventing future selection.`}
                variant="danger"
                confirmText="Archive Category"
                cancelText="Cancel"
                loading={busy}
            />
        </>
    );
}
