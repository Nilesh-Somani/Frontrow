import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./auth/authSlice";
import userReducer from "./user/userSlice";
import eventsReducer from "./events/eventsSlice";
import eventFiltersReducer from "./events/eventFiltersSlice";
import eventDraftReducer from "./events/eventDraftSlice";
import venueReducer from "./venue/venueSlice";
import notificationsReducer from "./notifications/notificationsSlice";
import analyticsReducer from "./analytics/analyticsSlice";
import categoryReducer from "./category/categorySlice";
import bookingReducer from "./booking/bookingSlice";
import paymentReducer from "./payment/paymentSlice";
import adminEventsReducer from "./admin/adminEventsSlice";
import adminUsersReducer from "./admin/adminUsersSlice";
import organizerApplicationsReducer from "./admin/organizerApplicationsSlice";
import permissionsReducer from "./admin/permissionsSlice";
import adminAttendeesReducer from "./admin/adminAttendeesSlice";
import organizerAttendeesReducer from "./organizer/organizerAttendeesSlice";
import preferenceReducer from "./preferences/preferenceSlice";
import errorsReducer from "./error/errorSlice";
import auditLogsReducer from "./admin/auditLogsSlice";

export const store = configureStore({
    reducer: {
        auth: authReducer,
        user: userReducer,
        events: eventsReducer,
        eventFilters: eventFiltersReducer,
        eventDraft: eventDraftReducer,
        venues: venueReducer,
        notifications: notificationsReducer,
        analytics: analyticsReducer,
        categories: categoryReducer,
        booking: bookingReducer,
        payment: paymentReducer,
        adminEvents: adminEventsReducer,
        adminUsers: adminUsersReducer,
        organizerApplications: organizerApplicationsReducer,
        permissions: permissionsReducer,
        adminAttendees: adminAttendeesReducer,
        organizerAttendees: organizerAttendeesReducer,
        preferences: preferenceReducer,
        errors: errorsReducer,
        auditLogs: auditLogsReducer,
    },
});

export default store;