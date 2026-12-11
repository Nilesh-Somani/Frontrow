import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "../../api/axios";

export const fetchPermissions = createAsyncThunk(
    "permissions/fetchAll",
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await axios.get("/admin/permissions");
            return data.data;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || "Failed to fetch permissions"
            );
        }
    }
);

export const updateUserRolePermission = createAsyncThunk(
    "permissions/updateUserRole",
    async ({ key, resetToDefault = false }, { getState, rejectWithValue }) => {
        try {
            const state = getState().permissions;
            const currentPerms = state.userRole?.permissions || {};
            const payload = resetToDefault
                ? { role: "user", resetToDefault: true }
                : {
                      role: "user",
                      permissions: {
                          ...currentPerms,
                          [key]: !currentPerms[key],
                      },
                  };

            const { data } = await axios.patch("/admin/permissions/role/user", payload);
            return data.data.userRole;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || err.message || "Failed to update user role permissions"
            );
        }
    }
);

export const updateAccountPermission = createAsyncThunk(
    "permissions/updateAccount",
    async ({ userId, key, resetToDefault = false }, { getState, rejectWithValue }) => {
        try {
            const state = getState().permissions;
            const targetAccount =
                state.organizers.find((a) => a._id === userId) ||
                state.admins.find((a) => a._id === userId);

            if (!targetAccount && !resetToDefault) {
                throw new Error("Target account not found");
            }

            const currentPerms = targetAccount?.permissions || {};
            const payload = resetToDefault
                ? { resetToDefault: true }
                : {
                      permissions: {
                          ...currentPerms,
                          [key]: !currentPerms[key],
                      },
                  };

            const { data } = await axios.patch(`/admin/permissions/account/${userId}`, payload);
            return data.data.account;
        } catch (err) {
            return rejectWithValue(
                err.response?.data?.message || err.message || "Failed to update account permissions"
            );
        }
    }
);

const initialState = {
    userRole: { role: "user", permissions: {} },
    organizers: [],
    admins: [],
    domains: [],
    loading: false,
    saving: false,
    error: null,
};

const permissionsSlice = createSlice({
    name: "permissions",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchPermissions.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchPermissions.fulfilled, (state, action) => {
                state.loading = false;
                state.userRole = action.payload.userRole || { role: "user", permissions: {} };
                state.organizers = action.payload.organizers || [];
                state.admins = action.payload.admins || [];
                state.domains = action.payload.domains || [];
            })
            .addCase(fetchPermissions.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload;
            })
            .addCase(updateUserRolePermission.pending, (state) => {
                state.saving = true;
            })
            .addCase(updateUserRolePermission.fulfilled, (state, action) => {
                state.saving = false;
                if (action.payload) {
                    state.userRole = action.payload;
                }
            })
            .addCase(updateUserRolePermission.rejected, (state) => {
                state.saving = false;
            })
            .addCase(updateAccountPermission.pending, (state) => {
                state.saving = true;
            })
            .addCase(updateAccountPermission.fulfilled, (state, action) => {
                state.saving = false;
                const updated = action.payload;
                if (!updated) return;

                const orgIdx = state.organizers.findIndex((a) => a._id === updated._id);
                if (orgIdx !== -1) {
                    state.organizers[orgIdx] = updated;
                }
                const adminIdx = state.admins.findIndex((a) => a._id === updated._id);
                if (adminIdx !== -1) {
                    state.admins[adminIdx] = updated;
                }
            })
            .addCase(updateAccountPermission.rejected, (state) => {
                state.saving = false;
            });
    },
});

export default permissionsSlice.reducer;
