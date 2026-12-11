import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Shared management table/list hook handling debounced search, filter, sort,
 * status tab, server-side pagination, and multi-row bulk selection state.
 *
 * Changing search, filter, sortBy, status, or page-size automatically resets
 * pagination to page 1 and clears stale selections.
 */
export function useDataFilters({
    initialSearch = "",
    initialFilter = "",
    initialSort = "",
    initialStatus = "",
    initialPage = 1,
    initialLimit = 10,
    debounceMs = 250,
} = {}) {
    const [search, setSearchState] = useState(initialSearch);
    const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
    const [filter, setFilterState] = useState(initialFilter);
    const [sortBy, setSortByState] = useState(initialSort);
    const [status, setStatusState] = useState(initialStatus);
    const [page, setPageState] = useState(Math.max(1, Number(initialPage) || 1));
    const [limit, setLimitState] = useState(Math.max(1, Number(initialLimit) || 10));
    const [selectedIds, setSelectedIds] = useState([]);

    useEffect(() => {
        if (debounceMs <= 0) return;
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
        }, debounceMs);
        return () => clearTimeout(timer);
    }, [search, debounceMs]);

    const effectiveDebouncedSearch = debounceMs <= 0 ? search : debouncedSearch;

    const setSearch = useCallback((nextValue) => {
        setSearchState(typeof nextValue === "string" ? nextValue : "");
        setPageState(1);
        setSelectedIds([]);
    }, []);

    const setFilter = useCallback((nextValue) => {
        setFilterState(nextValue ?? "");
        setPageState(1);
        setSelectedIds([]);
    }, []);

    const setSortBy = useCallback((nextValue) => {
        setSortByState(nextValue ?? "");
        setPageState(1);
        setSelectedIds([]);
    }, []);

    const setStatus = useCallback((nextValue) => {
        setStatusState(nextValue ?? "");
        setPageState(1);
        setSelectedIds([]);
    }, []);

    const setPage = useCallback((nextPage) => {
        const parsed = Math.max(1, Number(nextPage) || 1);
        setPageState(parsed);
        setSelectedIds([]);
    }, []);

    const setLimit = useCallback((nextLimit) => {
        const parsed = Math.max(1, Number(nextLimit) || 10);
        setLimitState(parsed);
        setPageState(1);
        setSelectedIds([]);
    }, []);

    const resetFilters = useCallback(() => {
        setSearchState(initialSearch);
        setDebouncedSearch(initialSearch);
        setFilterState(initialFilter);
        setSortByState(initialSort);
        setStatusState(initialStatus);
        setPageState(Math.max(1, Number(initialPage) || 1));
        setLimitState(Math.max(1, Number(initialLimit) || 10));
        setSelectedIds([]);
    }, [initialSearch, initialFilter, initialSort, initialStatus, initialPage, initialLimit]);

    const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

    const isSelected = useCallback((id) => selectedSet.has(String(id)), [selectedSet]);

    const toggleSelect = useCallback((id) => {
        const key = String(id || "").trim();
        if (!key) return;
        setSelectedIds((prev) =>
            prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
        );
    }, []);

    const toggleSelectAll = useCallback((itemsOrIds = []) => {
        const normalizedIds = itemsOrIds
            .map((entry) => (typeof entry === "object" && entry !== null ? entry._id || entry.id : entry))
            .filter(Boolean)
            .map((id) => String(id));

        if (normalizedIds.length === 0) {
            setSelectedIds([]);
            return;
        }

        setSelectedIds((prev) => {
            const prevSet = new Set(prev);
            const allPresent = normalizedIds.every((id) => prevSet.has(id));
            if (allPresent) {
                return prev.filter((id) => !normalizedIds.includes(id));
            }
            const next = new Set(prev);
            normalizedIds.forEach((id) => next.add(id));
            return Array.from(next);
        });
    }, []);

    const areAllSelected = useCallback(
        (itemsOrIds = []) => {
            const normalizedIds = itemsOrIds
                .map((entry) =>
                    typeof entry === "object" && entry !== null ? entry._id || entry.id : entry
                )
                .filter(Boolean)
                .map((id) => String(id));
            return normalizedIds.length > 0 && normalizedIds.every((id) => selectedSet.has(id));
        },
        [selectedSet]
    );

    const clearSelection = useCallback(() => {
        setSelectedIds([]);
    }, []);

    const queryParams = useMemo(() => {
        const params = { page, limit };
        if (effectiveDebouncedSearch && effectiveDebouncedSearch.trim()) {
            params.search = effectiveDebouncedSearch.trim();
        }
        if (filter) params.filter = filter;
        if (sortBy) params.sortBy = sortBy;
        if (status) params.status = status;
        return params;
    }, [page, limit, effectiveDebouncedSearch, filter, sortBy, status]);

    return {
        search,
        debouncedSearch: effectiveDebouncedSearch,
        filter,
        sortBy,
        status,
        page,
        limit,
        selectedIds,
        selectedCount: selectedIds.length,
        setSearch,
        setFilter,
        setSortBy,
        setStatus,
        setPage,
        setLimit,
        resetFilters,
        isSelected,
        toggleSelect,
        toggleSelectAll,
        areAllSelected,
        clearSelection,
        queryParams,
    };
}
