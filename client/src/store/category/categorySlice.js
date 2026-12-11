import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";
import {
    CATEGORY_CACHE_TTL_MS,
    resolveCategoryCacheKey,
    computeCategoriesDigest,
    readCategoryCache,
    writeCategoryCache,
    invalidateCategoryCache,
} from "../../utils/categoryCache";

export {
    CATEGORY_CACHE_TTL_MS,
    computeCategoriesDigest,
    readCategoryCache,
    writeCategoryCache,
    invalidateCategoryCache,
};

/* ============================================================
   Async Thunks
   ============================================================ */

/**
 * Fetch all visible categories (global approved + user's own custom scoped categories)
 * Uses a 1-minute browser sessionStorage cache + digest diff check to prevent redundant fetches.
 * Optional params: { all?: boolean, force?: boolean }
 */
export const fetchCategories = createAsyncThunk(
    "categories/fetchAll",
    async (params = {}, { rejectWithValue }) => {
        try {
            const cacheKey = resolveCategoryCacheKey(params);
            const cached = readCategoryCache(cacheKey);

            if (
                !params?.force &&
                cached &&
                Date.now() - cached.ts < CATEGORY_CACHE_TTL_MS
            ) {
                return {
                    categories: cached.categories,
                    fromCache: true,
                    unchanged: true,
                };
            }

            const queryParams = { ...params };
            delete queryParams.force;
            const response = await axios.get("/categories", { params: queryParams });

            const categories = response.data.data?.categories;

            if (!categories) {
                throw new Error("Invalid categories response format");
            }

            const nextDigest = computeCategoriesDigest(categories);
            const unchanged = Boolean(cached?.digest && cached.digest === nextDigest);
            writeCategoryCache(cacheKey, categories);

            return {
                categories,
                fromCache: false,
                unchanged,
            };
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to fetch categories"
            );
        }
    }
);

/**
 * Create new category (Admin creates global; Organizer/User creates custom scoped category)
 * Payload: { name, description?, icon?, scope?, eventId? }
 */
export const createCategory = createAsyncThunk(
    "categories/create",
    async (payload, { rejectWithValue }) => {
        try {
            const response = await axios.post("/categories", payload);
            invalidateCategoryCache();
            return {
                category: response.data.data,
                message: response.data.message,
            };
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to create category"
            );
        }
    }
);

/**
 * Review a custom organizer/applicant category (Admin)
 * Payload: { categoryId, decision: "approve_global" | "keep_scoped", scope?: "organizer" | "event" }
 */
export const reviewCategoryScope = createAsyncThunk(
    "categories/reviewScope",
    async ({ categoryId, decision = "approve_global", scope = "organizer" }, { rejectWithValue }) => {
        try {
            const response = await axios.patch(`/categories/${categoryId}/review`, {
                decision,
                scope,
            });
            invalidateCategoryCache();
            return {
                category: response.data.data,
                message: response.data.message,
            };
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to review category"
            );
        }
    }
);

export const updateCategory = createAsyncThunk(
    "categories/update",
    async ({ categoryId, payload }, { rejectWithValue }) => {
        try {
            const response = await axios.put(`/categories/${categoryId}`, payload);
            invalidateCategoryCache();
            return response.data.data;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to update category"
            );
        }
    }
);

export const deleteCategory = createAsyncThunk(
    "categories/delete",
    async (categoryId, { rejectWithValue }) => {
        try {
            await axios.delete(`/categories/${categoryId}`);
            invalidateCategoryCache();
            return categoryId;
        } catch (error) {
            return rejectWithValue(
                error.response?.data?.message || "Failed to delete category"
            );
        }
    }
);

/* ============================================================
   Initial State
   ============================================================ */

const initialState = {
    categories: [],
    loading: false,
    error: null,
};

/* ============================================================
   Slice
   ============================================================ */

const categorySlice = createSlice({
    name: "categories",
    initialState,
    reducers: {
        /**
         * Allows local reset (logout, app reset, etc.)
         */
        resetCategories(state) {
            state.categories = [];
            state.loading = false;
            state.error = null;
            invalidateCategoryCache();
        },
    },
    extraReducers: (builder) => {
        builder

            /* ---------------- FETCH ---------------- */
            .addCase(fetchCategories.pending, (state, action) => {
                // Avoid UI loading flicker when returning fresh cached categories
                if (state.categories.length === 0 || action.meta?.arg?.force) {
                    state.loading = true;
                }
                state.error = null;
            })
            .addCase(fetchCategories.fulfilled, (state, action) => {
                state.loading = false;

                const payloadList = Array.isArray(action.payload)
                    ? action.payload
                    : action.payload?.categories || [];
                const unchanged =
                    !Array.isArray(action.payload) && Boolean(action.payload?.unchanged);

                if (unchanged && state.categories.length > 0) {
                    return;
                }

                // Ensure uniqueness by _id/slug/name while preserving backend Best-Criteria order
                const uniqueMap = new Map();
                payloadList.forEach((cat) => {
                    const key = cat?._id || cat?.slug || cat?.name;
                    if (key) {
                        uniqueMap.set(String(key), cat);
                    }
                });

                state.categories = Array.from(uniqueMap.values());
            })
            .addCase(fetchCategories.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })

            /* ---------------- CREATE ---------------- */
            .addCase(createCategory.pending, (state) => {
                state.error = null;
            })
            .addCase(createCategory.fulfilled, (state, action) => {
                const created = action.payload?.category || action.payload;
                if (!created) return;

                const idx = state.categories.findIndex(
                    (cat) =>
                        (created._id && cat._id === created._id) ||
                        cat.name?.toLowerCase() === created.name?.toLowerCase()
                );

                if (idx === -1) {
                    state.categories.push(created);
                } else {
                    state.categories[idx] = created;
                }
            })
            .addCase(createCategory.rejected, (state, action) => {
                state.error = action.payload;
            })

            /* ---------------- REVIEW SCOPE (ADMIN) ---------------- */
            .addCase(reviewCategoryScope.fulfilled, (state, action) => {
                const updated = action.payload?.category;
                if (!updated) return;
                const idx = state.categories.findIndex((cat) => cat._id === updated._id);
                if (idx !== -1) {
                    state.categories[idx] = updated;
                }
            })

            /* ---------------- UPDATE (ADMIN) ---------------- */
            .addCase(updateCategory.fulfilled, (state, action) => {
                const updated = action.payload;
                if (!updated?._id) return;
                const idx = state.categories.findIndex((cat) => cat._id === updated._id);
                if (idx !== -1) {
                    state.categories[idx] = { ...state.categories[idx], ...updated };
                }
            })

            /* ---------------- DELETE (ADMIN) ---------------- */
            .addCase(deleteCategory.fulfilled, (state, action) => {
                state.categories = state.categories.filter((cat) => cat._id !== action.payload);
            });
    },
});

/* ============================================================
   Exports
   ============================================================ */

export const { resetCategories } = categorySlice.actions;
export default categorySlice.reducer;
