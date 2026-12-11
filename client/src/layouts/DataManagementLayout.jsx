import FilterBar from "../components/FilterBar";
import AdminShell from "./AdminShell";

export default function DataManagementLayout({
    title,
    description,
    actions,
    stats,
    filterProps,
    bulkBar,
    pagination,
    children,
    adminShell = false,
    adminCounts = null,
    onOpenCategories = null,
    onCategoriesUpdated = null,
}) {
    const content = (
        <main className="flex-1 min-w-0">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">

                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 lg:mb-8">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">{title}</h1>
                        {description && (
                            <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 mt-1.5">{description}</p>
                        )}
                    </div>

                    {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
                </div>

                {/* Stats */}
                {stats && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6 mb-6 lg:mb-8">
                        {stats}
                    </div>
                )}

                {/* Filters */}
                {filterProps && (
                    <div className="mb-6">
                        <FilterBar {...filterProps} />
                    </div>
                )}

                {/* Optional Bulk Selection / Action Bar */}
                {bulkBar && <div className="mb-4">{bulkBar}</div>}

                {/* Content */}
                {children}

                {/* Optional Server-Side Pagination */}
                {pagination}
            </div>
        </main>
    );

    if (adminShell) {
        return (
            <AdminShell
                counts={adminCounts}
                onOpenCategories={onOpenCategories}
                onCategoriesUpdated={onCategoriesUpdated}
            >
                {content}
            </AdminShell>
        );
    }

    return content;
}
