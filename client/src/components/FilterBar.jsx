import Dropdown from "./Dropdown";
import SearchInput from "../ui/SearchInput";
import StatusTabs from "./StatusTabs";

export default function FilterBar({
    searchValue,
    onSearchChange,

    sortValue,
    onSortChange,
    sortOptions = [],

    filterValue,
    onFilterChange,
    filterOptions = [],
    filterPlaceholder = "Filter",

    secondaryFilterValue,
    onSecondaryFilterChange,
    secondaryFilterOptions = [],
    secondaryFilterPlaceholder = "Filter",

    statusValue,
    onStatusChange,
    statusTabs = [],

    onReset,
    hasActiveFilters = false,
}) {
    return (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 flex flex-wrap items-center gap-4 shadow-xs">
            {/* Search */}
            {onSearchChange && (
                <div className="w-full sm:w-64">
                    <SearchInput
                        value={searchValue}
                        onChange={onSearchChange}
                        placeholder="Search records..."
                    />
                </div>
            )}

            {/* Filter Dropdown */}
            {filterOptions.length > 0 && (
                <Dropdown
                    value={filterValue}
                    options={filterOptions}
                    onChange={onFilterChange}
                    placeholder={filterPlaceholder}
                    variant="filter"
                    width="w-48 sm:w-56"
                />
            )}

            {/* Secondary Filter Dropdown (e.g. Organizer) */}
            {secondaryFilterOptions.length > 0 && (
                <Dropdown
                    value={secondaryFilterValue}
                    options={secondaryFilterOptions}
                    onChange={onSecondaryFilterChange}
                    placeholder={secondaryFilterPlaceholder}
                    variant="filter"
                    width="w-48 sm:w-56"
                />
            )}

            {/* Sort Dropdown */}
            {sortOptions.length > 0 && (
                <Dropdown
                    value={sortValue}
                    options={sortOptions}
                    onChange={onSortChange}
                    placeholder="Sort By"
                    variant="filter"
                    width="w-48 sm:w-56"
                />
            )}

            {/* Admin Status Tabs */}
            {statusTabs.length > 0 && (
                <StatusTabs
                    value={statusValue}
                    onChange={onStatusChange}
                    tabs={statusTabs}
                />
            )}

            {/* Single Canonical Reset Filters Action */}
            {onReset && hasActiveFilters && (
                <button
                    type="button"
                    onClick={onReset}
                    className="ml-auto px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer"
                >
                    Clear all
                </button>
            )}
        </div>
    );
}