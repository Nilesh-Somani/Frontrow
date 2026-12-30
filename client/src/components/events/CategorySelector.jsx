import { useMemo, useState, useCallback } from "react";
import { useDispatch } from "react-redux";
import { createCategory } from "../../store/category/categorySlice";
import { uploadImage } from "../../store/upload/uploadSlice";
import { getCategoryIcon, getCustomCategoryIconUrl } from "../../utils/categoryIcons";
import { resolveMediaUrl } from "../../utils/mediaUrl";
import {
    validateSingleTypeCategoryName,
} from "../../utils/categoryValidation";
import {
    filterCategoriesByQuery,
} from "../../utils/categoryUtils";
import { FileUpload, Input, MultiSelect } from "../../ui";
import { AddIcon, ImageIcon, DeleteIcon } from "../Icon";

/**
 * Shared Single-Type Category Selector & Custom Category Proposer
 *
 * Used in Create Event (`BasicInfoTab`) and Organizer Application (`OrganizerApplication`).
 * - Compact searchable custom MultiSelect dropdown with selected tag pills (zero truncated card labels)
 * - Displays icons for every category via `getCategoryIcon`
 * - Enforces single-type category rule (rejects "Art & Science", suggests splitting into "Art" and "Science")
 * - Allows organizers/applicants to add new categories scoped to their account or event,
 *   awaiting optional Admin approval for global promotion
 */
export default function CategorySelector({
    categories = [],
    selectedValues = [],
    onChange,
    valueKey = "_id", // "_id" | "name"
    allowEventScope = false,
    hasError = false,
    label = "Categories *",
    helperText = "",
}) {
    const dispatch = useDispatch();

    const [showCustomForm, setShowCustomForm] = useState(false);
    const [customName, setCustomName] = useState("");
    const [customScope, setCustomScope] = useState("organizer"); // "organizer" | "event"
    const [customIconUrl, setCustomIconUrl] = useState("");
    const [iconUploading, setIconUploading] = useState(false);
    const [customError, setCustomError] = useState("");
    const [customSuggestedParts, setCustomSuggestedParts] = useState([]);
    const [customStatusMsg, setCustomStatusMsg] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const resolveValue = useCallback(
        (cat) => {
            if (!cat) return "";
            if (valueKey === "name") return cat.name;
            return cat._id || cat.slug || cat.name;
        },
        [valueKey]
    );

    const categoryOptions = useMemo(() => {
        return categories.map((cat) => ({
            value: resolveValue(cat),
            label: cat.name,
            raw: cat,
        }));
    }, [categories, resolveValue]);

    const filterCategoryOption = useCallback((opt, query) => {
        const cat = opt?.raw;
        if (!cat) {
            return String(opt?.label || "")
                .toLowerCase()
                .includes(String(query || "").trim().toLowerCase());
        }
        return filterCategoriesByQuery([cat], query).length > 0;
    }, []);

    const openCustomCreatorWithSeed = (seedName = "") => {
        setShowCustomForm(true);
        setCustomError("");
        setCustomSuggestedParts([]);
        if (seedName.trim()) {
            setCustomName(seedName.trim());
        }
    };

    const handleCustomIconUpload = async (fileOrEvent) => {
        const file = fileOrEvent instanceof File ? fileOrEvent : fileOrEvent?.target?.files?.[0];
        if (fileOrEvent?.target) {
            fileOrEvent.target.value = "";
        }
        if (!file) return;
        setCustomError("");
        setIconUploading(true);
        try {
            const uploaded = await dispatch(
                uploadImage({ file, folder: "categories" })
            ).unwrap();
            if (uploaded?.url) {
                setCustomIconUrl(uploaded.url);
            }
        } catch (err) {
            setCustomError(typeof err === "string" ? err : "Failed to upload category icon");
        } finally {
            setIconUploading(false);
        }
    };

    const submitSingleCategory = async (nameToCreate) => {
        const check = validateSingleTypeCategoryName(nameToCreate);
        if (!check.isValid) {
            setCustomError(check.error);
            setCustomSuggestedParts(check.suggestedParts || []);
            return null;
        }

        const resultAction = await dispatch(
            createCategory({
                name: check.normalized,
                scope: allowEventScope ? customScope : "organizer",
                ...(customIconUrl ? { icon: customIconUrl } : {}),
            })
        );

        if (createCategory.rejected.match(resultAction)) {
            throw new Error(resultAction.payload || "Could not create custom category");
        }

        return resultAction.payload?.category || resultAction.payload;
    };

    const handleAddCustomCategory = async () => {
        setCustomError("");
        setCustomStatusMsg("");
        const check = validateSingleTypeCategoryName(customName);
        if (!check.isValid) {
            setCustomError(check.error);
            setCustomSuggestedParts(check.suggestedParts || []);
            return;
        }

        setSubmitting(true);
        try {
            const created = await submitSingleCategory(check.normalized);
            if (created) {
                const val = resolveValue(created);
                if (val && !selectedValues.includes(val)) {
                    onChange?.([...selectedValues, val]);
                }
                setCustomName("");
                setCustomIconUrl("");
                setCustomSuggestedParts([]);
                setCustomStatusMsg(
                    created.scope === "global" && created.approvalStatus === "approved"
                        ? `"${created.name}" is already a global category and has been selected.`
                        : `"${created.name}" added for ${customScope === "event" ? "this event" : "your organizer events"} (pending admin review for global availability).`
                );
            }
        } catch (err) {
            setCustomError(err.message || "Failed to add custom category");
        } finally {
            setSubmitting(false);
        }
    };

    const handleSplitAndAddAll = async () => {
        if (customSuggestedParts.length === 0) return;
        setCustomError("");
        setCustomStatusMsg("");
        setSubmitting(true);

        try {
            const addedNames = [];
            const nextSelected = [...selectedValues];

            for (const part of customSuggestedParts) {
                const created = await submitSingleCategory(part);
                if (created) {
                    const val = resolveValue(created);
                    if (val && !nextSelected.includes(val)) {
                        nextSelected.push(val);
                    }
                    addedNames.push(created.name);
                }
            }

            if (addedNames.length > 0) {
                onChange?.(nextSelected);
                setCustomName("");
                setCustomIconUrl("");
                setCustomSuggestedParts([]);
                setCustomStatusMsg(
                    `Added single-type categories (${addedNames.join(", ")}) separately for ${customScope === "event" ? "this event" : "your organizer events"}.`
                );
            }
        } catch (err) {
            setCustomError(err.message || "Failed to add split categories");
        } finally {
            setSubmitting(false);
        }
    };

    const renderCategoryIcon = (cat, size = 14) => {
        if (!cat) return null;
        const customImg = getCustomCategoryIconUrl(cat);
        const IconComp = getCategoryIcon(cat);
        return (
            <span className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 overflow-hidden bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-300">
                {customImg ? (
                    <img
                        src={customImg}
                        alt={cat.name}
                        className="w-4 h-4 object-contain rounded-full"
                    />
                ) : (
                    <IconComp size={size} />
                )}
            </span>
        );
    };

    return (
        <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {label}
                </label>

                <button
                    type="button"
                    onClick={() => {
                        setShowCustomForm((prev) => !prev);
                        setCustomError("");
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-lg border border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 bg-white dark:bg-gray-800 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition cursor-pointer"
                >
                    <AddIcon size={13} />
                    <span>{showCustomForm ? "Hide Custom Category" : "Add Custom Category"}</span>
                </button>
            </div>

            <MultiSelect
                options={categoryOptions}
                value={selectedValues}
                onChange={onChange}
                placeholder={
                    categories.length === 0
                        ? "Loading categories..."
                        : "Search and select categories..."
                }
                searchable={true}
                searchPlaceholder="Search categories by name or keyword..."
                hasError={hasError}
                helperText={helperText}
                filterOption={filterCategoryOption}
                maxDropdownHeight={300}
                renderTag={(opt, rawVal) => {
                    const cat = opt?.raw;
                    if (!cat) {
                        const looksLikeObjectId =
                            typeof rawVal === "string" && /^[a-f0-9]{24}$/i.test(rawVal);
                        return (
                            <span>
                                {looksLikeObjectId ? "Selected category" : String(rawVal)}
                            </span>
                        );
                    }
                    const isScopedCustom = cat.scope && cat.scope !== "global";
                    return (
                        <span className="inline-flex items-center gap-1.5">
                            {renderCategoryIcon(cat, 12)}
                            <span>{cat.name}</span>
                            {isScopedCustom && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                                    {cat.scope}
                                </span>
                            )}
                        </span>
                    );
                }}
                renderOption={(opt) => {
                    const cat = opt?.raw;
                    if (!cat) return <span>{opt?.label}</span>;
                    const isScopedCustom = cat.scope && cat.scope !== "global";
                    return (
                        <div className="flex items-center justify-between gap-2 w-full">
                            <div className="flex items-center gap-2.5 min-w-0">
                                {renderCategoryIcon(cat, 14)}
                                <span className="text-sm font-medium text-gray-800 dark:text-gray-100">
                                    {cat.name}
                                </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {isScopedCustom && (
                                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                        {cat.approvalStatus === "pending"
                                            ? "Pending global review"
                                            : `Private (${cat.scope})`}
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                }}
                emptyContent={({ search, close }) => (
                    <div className="px-4 py-4 text-center space-y-2">
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                            No matching categories found.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                close();
                                openCustomCreatorWithSeed(search);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition cursor-pointer"
                        >
                            <AddIcon size={13} />
                            <span>
                                {search.trim()
                                    ? `Create "${search.trim()}" as custom category`
                                    : "Add Custom Category"}
                            </span>
                        </button>
                    </div>
                )}
                dropdownFooter={({ search, close }) => (
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-gray-500 dark:text-gray-400">
                            {selectedValues.length} selected
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                close();
                                openCustomCreatorWithSeed(search);
                            }}
                            className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-semibold cursor-pointer"
                        >
                            <AddIcon size={13} />
                            <span>
                                {search.trim()
                                    ? `Create "${search.trim()}"`
                                    : "Add custom category"}
                            </span>
                        </button>
                    </div>
                )}
            />

            {/* Add Custom Single-Type Category Form */}
            {showCustomForm && (
                <div className="rounded-xl p-4 border border-purple-200 dark:border-purple-800/70 bg-purple-50/40 dark:bg-gray-800/70 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                        <div className="flex-1">
                            <Input
                                label="New Single-Type Category Name"
                                size="sm"
                                value={customName}
                                onChange={(val) => {
                                    setCustomName(val);
                                    if (customError) setCustomError("");
                                    if (customSuggestedParts.length) setCustomSuggestedParts([]);
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleAddCustomCategory();
                                    }
                                }}
                                placeholder="e.g. Robotics, Poetry, Origami"
                                error={customError}
                                helperText="One single concept only (not combined like 'Art & Science')."
                            />
                        </div>

                        <button
                            type="button"
                            disabled={submitting || iconUploading || !customName.trim()}
                            onClick={handleAddCustomCategory}
                            className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                        >
                            {submitting ? "Adding..." : "Add Category"}
                        </button>
                    </div>

                    {/* Custom Category Icon Image Uploader */}
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                        <div className="min-w-[240px] flex-1">
                            <FileUpload
                                accept="image/*"
                                showPreviews={false}
                                icon={ImageIcon}
                                disabled={iconUploading}
                                buttonLabel={iconUploading ? "Uploading icon..." : "Upload Icon"}
                                placeholder="Category Icon Image (Optional)"
                                onChange={(file) => {
                                    if (file) handleCustomIconUpload(file);
                                }}
                            />
                        </div>

                        {customIconUrl && (
                            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-purple-200 dark:border-purple-800">
                                <img
                                    src={resolveMediaUrl(customIconUrl)}
                                    alt="Custom category icon preview"
                                    className="w-6 h-6 object-contain rounded-full"
                                />
                                <span className="text-gray-600 dark:text-gray-300 font-medium">Custom icon ready</span>
                                <button
                                    type="button"
                                    aria-label="Remove custom icon"
                                    onClick={() => setCustomIconUrl("")}
                                    className="text-red-500 hover:text-red-700 cursor-pointer"
                                >
                                    <DeleteIcon size={14} />
                                </button>
                            </div>
                        )}
                    </div>

                    {allowEventScope && (
                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
                            <span className="font-medium">Availability if not approved globally:</span>
                            <button
                                type="button"
                                onClick={() => setCustomScope("organizer")}
                                className={`px-2.5 py-1 rounded-md border transition cursor-pointer ${
                                    customScope === "organizer"
                                        ? "bg-purple-100 dark:bg-purple-900/50 border-purple-400 dark:border-purple-600 text-purple-800 dark:text-purple-200 font-semibold"
                                        : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
                                }`}
                            >
                                Only for my organizer account
                            </button>
                            <button
                                type="button"
                                onClick={() => setCustomScope("event")}
                                className={`px-2.5 py-1 rounded-md border transition cursor-pointer ${
                                    customScope === "event"
                                        ? "bg-purple-100 dark:bg-purple-900/50 border-purple-400 dark:border-purple-600 text-purple-800 dark:text-purple-200 font-semibold"
                                        : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
                                }`}
                            >
                                Only for this event
                            </button>
                        </div>
                    )}

                    {/* Helpful 1-click split button when user enters "Art & Science" */}
                    {customSuggestedParts.length > 1 && (
                        <div className="flex flex-wrap items-center gap-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5 text-xs">
                            <span className="text-amber-800 dark:text-amber-200 font-medium">
                                Split automatically and add separately:
                            </span>
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={handleSplitAndAddAll}
                                className="px-3 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer transition"
                            >
                                Add {customSuggestedParts.map((p) => `"${p}"`).join(" & ")}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {customStatusMsg && (
                <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
                    ✓ {customStatusMsg}
                </p>
            )}
        </div>
    );
}
