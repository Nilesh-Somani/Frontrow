import { lazy, Suspense, useEffect } from "react";
import {
  createBrowserRouter,
  createRoutesFromElements,
  Outlet,
  Route,
  RouterProvider,
  useNavigation,
} from "react-router-dom";
import { useSelector } from "react-redux";
import MainLayout from "./layouts/MainLayout";
import AuthLayout from "./layouts/AuthLayout";
import ErrorLayout, { RouteErrorBoundary } from "./layouts/ErrorLayout";

// Public Page Imports
import Home from "./pages/Home";
const Events = lazy(() => import("./pages/Events"));
const EventDetails = lazy(() => import("./pages/EventDetails"));
const Categories = lazy(() => import("./pages/Categories"));
const Legal = lazy(() => import("./pages/Legal"));

// Auth Page + Component Imports
const Auth = lazy(() => import("./pages/Auth"));
const OAuthCallback = lazy(() => import("./pages/OAuthCallback"));
import ProtectedRoute from "./components/ProtectedRoutes";
import GuestRoute from "./components/GuestRoute";

// User Accessible Pages Imports
const Booking = lazy(() => import("./pages/Booking"));
const MyBookings = lazy(() => import("./pages/MyBookings"));
const OrganizerApplication = lazy(() => import("./pages/OrganizerApplication"));
const Profile = lazy(() => import("./pages/Profile"));

// Organizer Accessible Page Imports (code-split)
const CreateEvent = lazy(() => import("./pages/CreateEvent"));
const OrganizerAttendees = lazy(() => import("./pages/OrganizerAttendees"));
const TicketVerifier = lazy(() => import("./pages/TicketVerifier"));

// Admin Accessible Page Imports (code-split)
const AdminUserManagement = lazy(() => import("./pages/AdminUserManagement"));
const AdminPermissionManagement = lazy(() => import("./pages/AdminPermissionManagement"));
const AdminEventManagement = lazy(() => import("./pages/AdminEventManagement"));
const AdminOrganizerApplications = lazy(() => import("./pages/AdminOrganizerApplications"));
const AdminAttendeeManagement = lazy(() => import("./pages/AdminAttendeeManagement"));
const ErrorLogs = lazy(() => import("./pages/ErrorLogs"));
const AuditLogs = lazy(() => import("./pages/AuditLogs"));
const AdminWebsiteSettings = lazy(() => import("./pages/AdminWebsiteSettings"));

// Role-Based Accessible Page Imports (code-split)
const DashboardResolver = lazy(() => import("./pages/DashboardResolver"));
const Analytics = lazy(() => import("./pages/Analytics"));
const UserSettings = lazy(() => import("./pages/UserSettings"));

import NotFound from "./pages/NotFound";
const AboutProject = lazy(() => import("./pages/AboutProject"));
const Features = lazy(() => import("./pages/Features"));
const ArchitecturePage = lazy(() => import("./pages/ArchitecturePage"));
import ScrollManager from "./components/ScrollManager";
import { GlobalTooltip } from "./ui/Tooltip";
import OverlayLoader from "./ui/OverlayLoader";
import { OverlayLoaderProvider, useOverlayLoader } from "./context/OverlayLoaderContext";
import { applyTheme, initThemeListener } from "./utils/theme";
import {
  bookingLoader,
  categoriesLoader,
  eventDetailLoader,
  eventsLoader,
  homeLoader,
  myBookingsLoader,
  sessionLoader,
} from "./utils/routeLoaders";

const lazyPage = (element) => (
  <Suspense fallback={<OverlayLoader open message="Loading page..." />}>
    {element}
  </Suspense>
);

/**
 * Root router shell mounted inside RouterProvider context so global chrome helpers
 * (`ScrollManager`, `GlobalTooltip`, and transition-aware `OverlayLoader`) have router access.
 */
function RootShell() {
  const navigation = useNavigation();
  const { isOverlayLoading, message, subMessage } = useOverlayLoader();
  const isRouteLoading = navigation.state === "loading";

  return (
    <>
      <ScrollManager />
      <GlobalTooltip />
      <OverlayLoader
        open={isRouteLoading || isOverlayLoading}
        message={isOverlayLoading ? message : "Loading page..."}
        subMessage={isOverlayLoading ? subMessage : ""}
      />
      <Outlet />
    </>
  );
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<RootShell />} errorElement={<RouteErrorBoundary />} loader={sessionLoader}>
      {/* Main Application Shell (Navbar + Footer) */}
      <Route element={<MainLayout />} errorElement={<RouteErrorBoundary />}>
        <Route path="/" element={<Home />} loader={homeLoader} />
        <Route path="/section/:section" element={<Home />} loader={homeLoader} />

        {/* Clean semantic path-based event filter & sort routes */}
        <Route path="/events" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/search/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/category/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/tag/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/location/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/date/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/sortBy/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/sort/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/order/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/page/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/view/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/section/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/myEvents/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/allEvents/*" element={lazyPage(<Events />)} loader={eventsLoader} />
        <Route path="/events/filter/*" element={lazyPage(<Events />)} loader={eventsLoader} />

        {/* Event Details */}
        <Route path="/events/detail/:eventId" element={lazyPage(<EventDetails />)} loader={eventDetailLoader} />
        <Route path="/events/:eventId" element={lazyPage(<EventDetails />)} loader={eventDetailLoader} />

        <Route path="/categories" element={lazyPage(<Categories />)} loader={categoriesLoader} />
        <Route path="/categories/*" element={lazyPage(<Categories />)} loader={categoriesLoader} />
        <Route path="/about-project" element={lazyPage(<AboutProject />)} />
        <Route path="/about-project/section/:section" element={lazyPage(<AboutProject />)} />
        <Route path="/about-project/*" element={lazyPage(<AboutProject />)} />
        <Route path="/features" element={lazyPage(<Features />)} />
        <Route path="/features/*" element={lazyPage(<Features />)} />
        <Route path="/architecture" element={lazyPage(<ArchitecturePage />)} />
        <Route path="/architecture/*" element={lazyPage(<ArchitecturePage />)} />
        <Route path="/privacy" element={lazyPage(<Legal />)} />
        <Route path="/privacy/*" element={lazyPage(<Legal />)} />
        <Route path="/terms" element={lazyPage(<Legal />)} />
        <Route path="/terms/*" element={lazyPage(<Legal />)} />
        <Route path="/refund" element={lazyPage(<Legal />)} />
        <Route path="/refund/*" element={lazyPage(<Legal />)} />

        <Route path="/profile" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<Profile />)}
          </ProtectedRoute>
        } />
        <Route path="/profile/section" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<Profile />)}
          </ProtectedRoute>
        } />
        <Route path="/profile/section/:section" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<Profile />)}
          </ProtectedRoute>
        } />
        {/* Public user profile views (strictly read-only) */}
        <Route path="/profile/:identifier" element={lazyPage(<Profile />)} />
        <Route path="/users/profile/:identifier" element={lazyPage(<Profile />)} />

        <Route path="/booking/:id" loader={bookingLoader} element={
          <ProtectedRoute requiredPermission="bookings_create">
            {lazyPage(<Booking />)}
          </ProtectedRoute>
        } />
        <Route path="/mybookings" loader={myBookingsLoader} element={
          <ProtectedRoute requiredPermission="bookings_view">
            {lazyPage(<MyBookings />)}
          </ProtectedRoute>
        } />
        <Route path="/mybookings/status/:status" loader={myBookingsLoader} element={
          <ProtectedRoute requiredPermission="bookings_view">
            {lazyPage(<MyBookings />)}
          </ProtectedRoute>
        } />
        <Route path="/mybookings/*" loader={myBookingsLoader} element={
          <ProtectedRoute requiredPermission="bookings_view">
            {lazyPage(<MyBookings />)}
          </ProtectedRoute>
        } />
        <Route path="/my-bookings" loader={myBookingsLoader} element={
          <ProtectedRoute requiredPermission="bookings_view">
            {lazyPage(<MyBookings />)}
          </ProtectedRoute>
        } />
        <Route path="/my-bookings/status/:status" loader={myBookingsLoader} element={
          <ProtectedRoute requiredPermission="bookings_view">
            {lazyPage(<MyBookings />)}
          </ProtectedRoute>
        } />
        <Route path="/my-bookings/*" loader={myBookingsLoader} element={
          <ProtectedRoute requiredPermission="bookings_view">
            {lazyPage(<MyBookings />)}
          </ProtectedRoute>
        } />
        <Route path="/organizer-application" element={
          <ProtectedRoute allowedRoles={["user", "organizer"]} requiredPermission="organizers_apply">
            {lazyPage(<OrganizerApplication />)}
          </ProtectedRoute>
        } />
        <Route path="/organizer-application/*" element={
          <ProtectedRoute allowedRoles={["user", "organizer"]} requiredPermission="organizers_apply">
            {lazyPage(<OrganizerApplication />)}
          </ProtectedRoute>
        } />

        <Route path="/create-event" element={
          <ProtectedRoute requiredPermission="events_create">
            {lazyPage(<CreateEvent />)}
          </ProtectedRoute>
        } />
        <Route path="/create-event/*" element={
          <ProtectedRoute requiredPermission="events_create">
            {lazyPage(<CreateEvent />)}
          </ProtectedRoute>
        } />
        <Route path="/attendees" element={
          <ProtectedRoute requiredPermission={["bookings_status", "bookings_manage"]}>
            {lazyPage(<OrganizerAttendees />)}
          </ProtectedRoute>
        } />
        <Route path="/attendees/*" element={
          <ProtectedRoute requiredPermission={["bookings_status", "bookings_manage"]}>
            {lazyPage(<OrganizerAttendees />)}
          </ProtectedRoute>
        } />
        <Route path="/verify-ticket" element={
          <ProtectedRoute requiredPermission={["bookings_status", "bookings_manage", "ticket_verify"]}>
            {lazyPage(<TicketVerifier />)}
          </ProtectedRoute>
        } />
        <Route path="/verify-ticket/*" element={
          <ProtectedRoute requiredPermission={["bookings_status", "bookings_manage", "ticket_verify"]}>
            {lazyPage(<TicketVerifier />)}
          </ProtectedRoute>
        } />

        <Route path="/admin/users" element={
          <ProtectedRoute requiredPermission={["users_view", "users_manage"]}>
            {lazyPage(<AdminUserManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/users/*" element={
          <ProtectedRoute requiredPermission={["users_view", "users_manage"]}>
            {lazyPage(<AdminUserManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/permissions" element={
          <ProtectedRoute requiredPermission="permissions_manage">
            {lazyPage(<AdminPermissionManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/permissions/*" element={
          <ProtectedRoute requiredPermission="permissions_manage">
            {lazyPage(<AdminPermissionManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/events" element={
          <ProtectedRoute requiredPermission={["events_manage", "events_approve"]}>
            {lazyPage(<AdminEventManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/events/*" element={
          <ProtectedRoute requiredPermission={["events_manage", "events_approve"]}>
            {lazyPage(<AdminEventManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/applications" element={
          <ProtectedRoute requiredPermission={["organizers_manage", "organizers_approve"]}>
            {lazyPage(<AdminOrganizerApplications />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/applications/*" element={
          <ProtectedRoute requiredPermission={["organizers_manage", "organizers_approve"]}>
            {lazyPage(<AdminOrganizerApplications />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/attendees" element={
          <ProtectedRoute requiredPermission="bookings_manage">
            {lazyPage(<AdminAttendeeManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/attendees/*" element={
          <ProtectedRoute requiredPermission="bookings_manage">
            {lazyPage(<AdminAttendeeManagement />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/error-logs" element={
          <ProtectedRoute requiredPermission="error_logs_view">
            {lazyPage(<ErrorLogs />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/error-logs/*" element={
          <ProtectedRoute requiredPermission="error_logs_view">
            {lazyPage(<ErrorLogs />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/audit-logs" element={
          <ProtectedRoute requiredPermission="audit_logs_view">
            {lazyPage(<AuditLogs />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/audit-logs/*" element={
          <ProtectedRoute requiredPermission="audit_logs_view">
            {lazyPage(<AuditLogs />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/settings" element={
          <ProtectedRoute requiredPermission={["settings_manage", "permissions_manage"]}>
            {lazyPage(<AdminWebsiteSettings />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/settings/*" element={
          <ProtectedRoute requiredPermission={["settings_manage", "permissions_manage"]}>
            {lazyPage(<AdminWebsiteSettings />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/website-settings" element={
          <ProtectedRoute requiredPermission={["settings_manage", "permissions_manage"]}>
            {lazyPage(<AdminWebsiteSettings />)}
          </ProtectedRoute>
        } />
        <Route path="/admin/website-settings/*" element={
          <ProtectedRoute requiredPermission={["settings_manage", "permissions_manage"]}>
            {lazyPage(<AdminWebsiteSettings />)}
          </ProtectedRoute>
        } />

        <Route path="/dashboard" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<DashboardResolver />)}
          </ProtectedRoute>
        } />
        <Route path="/dashboard/*" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<DashboardResolver />)}
          </ProtectedRoute>
        } />
        <Route path="/analytics" element={
          <ProtectedRoute requiredPermission="analytics_view">
            {lazyPage(<Analytics />)}
          </ProtectedRoute>
        } />
        <Route path="/analytics/*" element={
          <ProtectedRoute requiredPermission="analytics_view">
            {lazyPage(<Analytics />)}
          </ProtectedRoute>
        } />
        <Route path="/settings" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<UserSettings />)}
          </ProtectedRoute>
        } />
        <Route path="/settings/section/:section" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<UserSettings />)}
          </ProtectedRoute>
        } />
        <Route path="/settings/*" element={
          <ProtectedRoute allowedRoles={["user", "organizer", "admin", "headAdmin"]}>
            {lazyPage(<UserSettings />)}
          </ProtectedRoute>
        } />
      </Route>

      {/* Dedicated Auth Shell (no marketing Navbar/Footer) */}
      <Route element={<AuthLayout />} errorElement={<RouteErrorBoundary />}>
        <Route path="/auth/oauth/callback/*" element={lazyPage(<OAuthCallback />)} />
        <Route path="/auth/oauth/callback" element={lazyPage(<OAuthCallback />)} />
        <Route path="/auth" element={
          <GuestRoute>
            {lazyPage(<Auth />)}
          </GuestRoute>
        } />
        <Route path="/auth/error/*" element={
          <GuestRoute>
            {lazyPage(<Auth />)}
          </GuestRoute>
        } />
        <Route path="/auth/:mode/error/*" element={
          <GuestRoute>
            {lazyPage(<Auth />)}
          </GuestRoute>
        } />
        <Route path="/auth/:mode/recovery/:recoveryToken" element={
          <GuestRoute>
            {lazyPage(<Auth />)}
          </GuestRoute>
        } />
        <Route path="/auth/:mode/recovery/*" element={
          <GuestRoute>
            {lazyPage(<Auth />)}
          </GuestRoute>
        } />
        <Route path="/auth/:mode" element={
          <GuestRoute>
            {lazyPage(<Auth />)}
          </GuestRoute>
        } />
      </Route>

      {/* Dedicated Error & 404 Shell */}
      <Route element={<ErrorLayout />} errorElement={<RouteErrorBoundary />}>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Route>
  )
);

export default function App() {
  const theme = useSelector((state) => state.preferences?.theme || "system");

  useEffect(() => {
    applyTheme(theme);
    const cleanup = initThemeListener();
    return cleanup;
  }, [theme]);

  return (
    <OverlayLoaderProvider>
      <RouterProvider
        router={router}
        fallbackElement={<OverlayLoader open message="Loading Frontrow..." />}
      />
    </OverlayLoaderProvider>
  );
}
