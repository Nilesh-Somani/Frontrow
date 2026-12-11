import { Button, Checkbox } from "../ui";

/**
 * Reusable bulk-selection & batch-action bar for admin and organizer tables/lists.
 * Renders a select-all toggle when items exist and reveals contextual bulk action
 * buttons whenever one or more rows are selected.
 */
export default function BulkActionBar({
    totalVisible = 0,
    selectedCount = 0,
    allSelected = false,
    onToggleSelectAll,
    onClearSelection,
    actions = [],
    selectAllLabel = "Select all on page",
    itemLabel = "selected",
    className = "",
}) {
    if (totalVisible === 0 && selectedCount === 0) return null;

    return (
        <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
                selectedCount > 0
                    ? "bg-purple-50/90 dark:bg-purple-950/35 border-purple-200 dark:border-purple-800/70"
                    : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
            } ${className}`}
        >
            <div className="flex flex-wrap items-center gap-3">
                {typeof onToggleSelectAll === "function" && (
                    <Checkbox
                        checked={allSelected}
                        onChange={() => onToggleSelectAll()}
                        label={selectAllLabel}
                        accent="purple"
                        labelClassName="text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200"
                    />
                )}

                {selectedCount > 0 && (
                    <div className="flex items-center gap-2 text-xs sm:text-sm">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold bg-purple-600 text-white">
                            {selectedCount} {itemLabel}
                        </span>
                        {typeof onClearSelection === "function" && (
                            <button
                                type="button"
                                onClick={onClearSelection}
                                className="text-xs font-medium text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                )}
            </div>

            {selectedCount > 0 && actions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    {actions.map((action) => (
                        <Button
                            key={action.label}
                            type="button"
                            size="sm"
                            variant={action.variant || "primary"}
                            loading={Boolean(action.loading)}
                            disabled={Boolean(action.disabled)}
                            onClick={action.onClick}
                        >
                            {action.label}
                        </Button>
                    ))}
                </div>
            )}
        </div>
    );
}
