import { Button, Select } from "../ui";

const DEFAULT_LIMIT_OPTIONS = [10, 20, 50];

/**
 * Shared server-side pagination footer with page navigation controls and page-size selector.
 */
export default function Pagination({
    page = 1,
    totalPages = 1,
    total = 0,
    limit = 10,
    itemLabel = "items",
    limitOptions = DEFAULT_LIMIT_OPTIONS,
    onPageChange,
    onLimitChange,
    className = "",
}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeTotalPages = Math.max(1, Number(totalPages) || 1);
    const safeTotal = Math.max(0, Number(total) || 0);
    const safeLimit = Math.max(1, Number(limit) || 10);

    if (safeTotal === 0) return null;

    const startItem = (safePage - 1) * safeLimit + 1;
    const endItem = Math.min(safeTotal, safePage * safeLimit);

    const buildPageNumbers = () => {
        if (safeTotalPages <= 5) {
            return Array.from({ length: safeTotalPages }, (_, idx) => idx + 1);
        }
        const pages = new Set([1, safeTotalPages, safePage - 1, safePage, safePage + 1]);
        return Array.from(pages)
            .filter((p) => p >= 1 && p <= safeTotalPages)
            .sort((a, b) => a - b);
    };

    const pageNumbers = buildPageNumbers();

    return (
        <div
            className={`mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-3 text-xs text-gray-600 dark:text-gray-400 shadow-2xs ${className}`}
        >
            <div className="flex flex-wrap items-center gap-3">
                <span>
                    Showing{" "}
                    <strong className="text-gray-900 dark:text-gray-100">
                        {startItem}–{endItem}
                    </strong>{" "}
                    of{" "}
                    <strong className="text-gray-900 dark:text-gray-100">{safeTotal}</strong>{" "}
                    {itemLabel}
                </span>

                {typeof onLimitChange === "function" && (
                    <div className="flex items-center gap-2">
                        <span className="text-gray-500 dark:text-gray-400">Per page:</span>
                        <div className="w-20">
                            <Select
                                value={String(safeLimit)}
                                onChange={(val) => onLimitChange(Number(val))}
                                options={limitOptions.map((opt) => ({
                                    label: String(opt),
                                    value: String(opt),
                                }))}
                                variant="admin"
                            />
                        </div>
                    </div>
                )}
            </div>

            <div className="flex items-center gap-1.5 self-center sm:self-auto">
                <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={safePage <= 1}
                    onClick={() => onPageChange?.(safePage - 1)}
                >
                    Previous
                </Button>

                {pageNumbers.map((p, idx) => {
                    const prevPage = pageNumbers[idx - 1];
                    const showEllipsis = prevPage && p - prevPage > 1;
                    return (
                        <span key={p} className="inline-flex items-center gap-1.5">
                            {showEllipsis && (
                                <span className="px-1 text-gray-400 select-none">…</span>
                            )}
                            <button
                                type="button"
                                onClick={() => onPageChange?.(p)}
                                aria-current={p === safePage ? "page" : undefined}
                                className={`min-w-8 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                                    p === safePage
                                        ? "bg-purple-600 border-purple-600 text-white shadow-2xs"
                                        : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                                }`}
                            >
                                {p}
                            </button>
                        </span>
                    );
                })}

                <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={safePage >= safeTotalPages}
                    onClick={() => onPageChange?.(safePage + 1)}
                >
                    Next
                </Button>
            </div>
        </div>
    );
}
