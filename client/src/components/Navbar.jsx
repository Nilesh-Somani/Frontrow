import { useState, useRef, useEffect, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { logout } from "../store/auth/authSlice";
import Tooltip from "../ui/Tooltip";
import {
    BrandIcon,
    HomeIcon,
    EventsIcon,
    CategoriesIcon,
    DashboardIcon,
    CreateEventIcon,
    AttendeesIcon,
    AnalyticsIcon,
    AuthAdminIcon,
    AuthUserIcon,
    BookingsIcon,
    ProfileIcon,
    BecomeOrganizerIcon,
    SettingsIcon,
    LogoutIcon,
    MenuIcon,
    CloseIcon,
    NotificationIcon,
    GlobeIcon,
    ErrorLogsIcon,
    AuditLogsIcon,
    QrScanIcon,
} from "./Icon";
import NotificationPopup from "./NotificationPopup";
import { useNotifications } from "../hooks/useNotifications";
import { usePreferences } from "../hooks/usePreferences";
import { hasPermission } from "../utils/permissions";

export default function Navbar() {
    const location = useLocation();
    const navigate = useNavigate();
    const dropdownRef = useRef(null);
    const dropdownLinksRef = useRef(null);
    const mobileMenuRef = useRef(null);
    const profileButtonRef = useRef(null);
    const mobileToggleRef = useRef(null);
    const notificationRef = useRef(null);

    const [open, setOpen] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const [dropdownPosition, setDropdownPosition] = useState({ placement: "bottom", maxHeight: 420 });

    // AUTH
    const authUser = useSelector((state) => state.auth?.user);
    const user = authUser;
    const isAuth = !!authUser;
    const role = authUser?.role; // guest | user | organizer | admin
    const dispatch = useDispatch();

    const { language, currency, timezone, t, openModal } = usePreferences();

    // LIVE NOTIFICATIONS
    const { unreadCount } = useNotifications();

    // BASE LINKS
    const baseLinks = [
        { name: t("nav.home"), path: "/", icon: HomeIcon },
        { name: t("nav.events"), path: "/events", icon: EventsIcon },
        { name: t("nav.categories"), path: "/categories", icon: CategoriesIcon },
    ];

    // DASHBOARD META (role-aware)
    const dashboardMeta = {
        user: { name: t("nav.dashboard"), path: "/dashboard", icon: DashboardIcon },
        organizer: { name: t("nav.organizerDashboard") || "Organizer Dashboard", path: "/dashboard", icon: DashboardIcon },
        admin: { name: t("nav.adminDashboard") || "Admin Dashboard", path: "/dashboard", icon: AuthAdminIcon },
        headAdmin: { name: t("nav.adminDashboard") || "Admin Dashboard", path: "/dashboard", icon: AuthAdminIcon },
        scanner: { name: "Ticket Scanner", path: "/verify-ticket", icon: QrScanIcon },
    };

    // PERMISSION-AWARE LINKS
    const computedUserLinks = user?.isScannerAccount || role === "scanner"
        ? [{ name: "Ticket Scanner", path: "/verify-ticket", icon: QrScanIcon }]
        : [
        ...(role === "organizer" && hasPermission(user, "events_create")
            ? [{ name: t("nav.createEvent") || "Create Event", path: "/create-event", icon: CreateEventIcon }]
            : []),
        ...(role === "organizer" && hasPermission(user, ["bookings_status", "bookings_manage"])
            ? [
                  { name: "Attendees", path: "/attendees", icon: AttendeesIcon },
                  { name: "Verify Tickets", path: "/verify-ticket", icon: QrScanIcon },
              ]
            : []),
        ...(hasPermission(user, "bookings_view")
            ? [{ name: t("nav.myBookings"), path: "/mybookings", icon: BookingsIcon }]
            : []),
        ...(hasPermission(user, ["users_view", "users_manage"])
            ? [{ name: "Users", path: "/admin/users", icon: AuthUserIcon }]
            : []),
        ...(hasPermission(user, ["events_manage", "events_approve"])
            ? [{ name: "Events", path: "/admin/events", icon: EventsIcon }]
            : []),
        ...(hasPermission(user, ["organizers_manage", "organizers_approve"])
            ? [{ name: "Applications", path: "/admin/applications", icon: AttendeesIcon }]
            : []),
        ...(hasPermission(user, "bookings_manage")
            ? [{ name: "Platform Attendees", path: "/admin/attendees", icon: AttendeesIcon }]
            : []),
        ...(hasPermission(user, "permissions_manage")
            ? [{ name: "Permissions", path: "/admin/permissions", icon: DashboardIcon }]
            : []),
        ...(hasPermission(user, "error_logs_view")
            ? [{ name: "Error Logs", path: "/admin/error-logs", icon: ErrorLogsIcon }]
            : []),
        ...(hasPermission(user, "audit_logs_view")
            ? [{ name: "Audit Logs", path: "/admin/audit-logs", icon: AuditLogsIcon }]
            : []),
        ...(hasPermission(user, ["settings_manage", "permissions_manage"])
            ? [{ name: "Website Settings", path: "/admin/settings", icon: GlobeIcon }]
            : []),
        ...(hasPermission(user, "analytics_view")
            ? [{ name: "Analytics", path: "/analytics", icon: AnalyticsIcon }]
            : []),
    ];

    const canApplyOrganizer =
        (role === "user" || (role === "organizer" && user?.organizerProfile?.status !== "approved")) &&
        hasPermission(user, "organizers_apply");

    // Links shown in MAIN NAV (desktop)
    const desktopNavLinks = [
        ...baseLinks,
        ...(role && dashboardMeta[role]
            ? [{ ...dashboardMeta[role] }]
            : []),
    ];

    const mobileNavLinks = [
        ...computedUserLinks,
        ...(canApplyOrganizer ? [{ name: "Become Organizer", path: "/organizer-application", icon: BecomeOrganizerIcon }] : []),
    ];

    const logoutHandler = () => dispatch(logout());

    const isActiveLink = (path) => {
        if (path === "/") return location.pathname === "/";
        return location.pathname.startsWith(path);
    };

    const updateDropdownPlacement = useCallback(() => {
        if (!profileButtonRef.current) return;
        const rect = profileButtonRef.current.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const VIEWPORT_PADDING = 12;
        const GAP = 8;
        const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_PADDING - GAP;
        const spaceAbove = rect.top - VIEWPORT_PADDING - GAP;

        const placement = spaceBelow < 220 && spaceAbove > spaceBelow ? "top" : "bottom";
        const availableHeight = placement === "top" ? spaceAbove : spaceBelow;
        const maxHeight = Math.max(160, Math.min(480, Math.round(availableHeight)));

        setDropdownPosition({ placement, maxHeight });
    }, []);

    const toggleDropdown = () => {
        if (!dropdownOpen) {
            updateDropdownPlacement();
        }
        setDropdownOpen((prev) => !prev);
    };

    useEffect(() => {
        if (!dropdownOpen) return;
        const handleResize = () => updateDropdownPlacement();
        window.addEventListener("resize", handleResize);
        return () => {
            window.removeEventListener("resize", handleResize);
        };
    }, [dropdownOpen, updateDropdownPlacement]);

    const scrollIntoViewIfNeeded = (el) => {
        const container = dropdownLinksRef.current;
        if (!container || !el) return;
        try {
            const cRect = container.getBoundingClientRect();
            const eRect = el.getBoundingClientRect();
            if (eRect.top < cRect.top) {
                container.scrollTop -= (cRect.top - eRect.top);
            } else if (eRect.bottom > cRect.bottom) {
                container.scrollTop += (eRect.bottom - cRect.bottom);
            }
        } catch {
            el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
        }
    };

    const handleDropdownKeyDown = (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const focusable = dropdownRef.current?.querySelectorAll(
                'a[href], button:not([disabled])'
            );
            if (!focusable || focusable.length === 0) return;
            const items = Array.from(focusable).filter((el) => el.offsetParent !== null);
            if (items.length === 0) return;
            const currentIndex = items.indexOf(document.activeElement);
            let nextIndex;
            if (e.key === "ArrowDown") {
                nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
            } else {
                nextIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
            }
            items[nextIndex]?.focus({ preventScroll: true });
            scrollIntoViewIfNeeded(items[nextIndex]);
        }
    };

    useEffect(() => {
        const handleOutsideInteraction = (e) => {
            // PROFILE DROPDOWN
            if (
                dropdownOpen &&
                dropdownRef.current &&
                !dropdownRef.current.contains(e.target) &&
                profileButtonRef.current &&
                !profileButtonRef.current.contains(e.target)
            ) {
                setDropdownOpen(false);
            }

            // NOTIFICATIONS POPUP
            if (
                notificationsOpen &&
                notificationRef.current &&
                !notificationRef.current.contains(e.target)
            ) {
                setNotificationsOpen(false);
            }

            // MOBILE MENU
            if (
                open &&
                mobileMenuRef.current &&
                !mobileMenuRef.current.contains(e.target) &&
                mobileToggleRef.current &&
                !mobileToggleRef.current.contains(e.target)
            ) {
                setOpen(false);
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                if (dropdownOpen) {
                    setDropdownOpen(false);
                    profileButtonRef.current?.focus({ preventScroll: true });
                }
                setNotificationsOpen(false);
                setOpen(false);
            }
        };

        const handleScroll = (e) => {
            if (dropdownRef.current && dropdownRef.current.contains(e.target)) return;
            if (notificationRef.current && notificationRef.current.contains(e.target)) return;
            if (dropdownOpen) setDropdownOpen(false);
            if (notificationsOpen) setNotificationsOpen(false);
        };

        document.addEventListener("mousedown", handleOutsideInteraction);
        document.addEventListener("keydown", handleKeyDown);
        window.addEventListener("scroll", handleScroll, true);

        return () => {
            document.removeEventListener("mousedown", handleOutsideInteraction);
            document.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("scroll", handleScroll, true);
        };
    }, [dropdownOpen, notificationsOpen, open]);

    return (
        <header className="w-full bg-white dark:bg-gray-900 shadow-xs fixed top-0 left-0 right-0 z-50 border-b border-gray-200 dark:border-gray-800 transition-colors">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
                {/* LOGO */}
                <Link
                    to="/"
                    className="flex items-center gap-1.5 sm:gap-2 font-bold text-lg sm:text-xl text-gray-900 dark:text-white shrink-0 whitespace-nowrap"
                >
                    <div className="w-7 h-7 sm:w-8 sm:h-8 bg-linear-to-r from-purple-600 to-pink-600 rounded-lg flex items-center justify-center shrink-0">
                        <BrandIcon className="text-white" />
                    </div>
                    <span>Frontrow</span>
                </Link>

                {/* DESKTOP NAV */}
                <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-gray-600 dark:text-gray-300">
                    {desktopNavLinks.map((link) => (
                        <Link
                            key={link.path + link.name}
                            to={link.path}
                            className={`px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                                isActiveLink(link.path)
                                    ? "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40"
                                    : "hover:text-purple-600 dark:hover:text-purple-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                            }`}
                        >
                            <span className="flex items-center gap-2">
                                {link.icon ? <link.icon size={16} /> : null}
                                {link.name}
                            </span>
                        </Link>
                    ))}
                </nav>

                {/* RIGHT SIDE */}
                <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                    {/* LANGUAGE & CURRENCY SWITCHER PILL */}
                    <Tooltip
                        content={`${t("settings.language") || "Language"}: ${language.toUpperCase()} | ${t("settings.currency") || "Currency"}: ${currency} | ${t("settings.timezone") || "Timezone"}: ${timezone}`}
                        variant="navbar"
                        placement="bottom"
                    >
                        <button
                            type="button"
                            onClick={() => openModal("custom")}
                            className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-purple-300 dark:hover:border-purple-500 bg-white dark:bg-gray-800 hover:bg-purple-50 dark:hover:bg-purple-950/30 text-[11px] sm:text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-purple-700 dark:hover:text-purple-300 transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                            aria-label="Preferences"
                        >
                            <GlobeIcon size={14} className="text-purple-600 shrink-0 hidden sm:inline" />
                            <span>{language.toUpperCase()}</span>
                            <span className="text-gray-300 dark:text-gray-600">·</span>
                            <span>{currency}</span>
                        </button>
                    </Tooltip>

                    {/* AUTH BUTTONS */}
                    {!isAuth ? (
                        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={() => navigate("/auth/signin")}
                                className="hidden sm:inline-flex items-center text-sm text-gray-700 dark:text-gray-300 hover:text-purple-600 dark:hover:text-purple-400 font-medium cursor-pointer whitespace-nowrap shrink-0 px-2 py-1.5"
                            >
                                {t("nav.signIn")}
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate("/auth/signup")}
                                className="font-medium rounded-lg bg-linear-to-r from-purple-600 to-pink-600 text-white px-2.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm cursor-pointer shadow-xs hover:shadow-md transition whitespace-nowrap shrink-0"
                            >
                                {t("nav.signUp")}
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                            {/* Notification Bell */}
                            <div className="relative" ref={notificationRef}>
                                <Tooltip
                                    content={unreadCount > 0 ? `${unreadCount} unread notification${unreadCount > 1 ? "s" : ""}` : "Notifications"}
                                    variant="navbar"
                                    placement="bottom"
                                >
                                    <button
                                        type="button"
                                        onClick={() => setNotificationsOpen((prev) => !prev)}
                                        className="relative p-1.5 sm:p-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer shrink-0"
                                        aria-label="Notifications"
                                        aria-expanded={notificationsOpen}
                                        aria-haspopup="true"
                                    >
                                        <NotificationIcon size={20} />
                                        {unreadCount > 0 && (
                                            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                                                {unreadCount > 9 ? "9+" : unreadCount}
                                            </span>
                                        )}
                                    </button>
                                </Tooltip>

                                <NotificationPopup
                                    open={notificationsOpen}
                                    onClose={() => setNotificationsOpen(false)}
                                />
                            </div>

                            <div className="hidden md:flex">
                                {canApplyOrganizer && (
                                    <Link
                                        to="/organizer-application"
                                        className="flex items-center gap-2 text-gray-700 dark:text-gray-300 hover:text-teal-600 dark:hover:text-teal-400 text-sm font-medium whitespace-nowrap"
                                    >
                                        <BecomeOrganizerIcon size={16} />
                                        Become Organizer
                                    </Link>
                                )}
                            </div>

                            {/* USER PROFILE DROPDOWN */}
                            <div className="relative group" ref={dropdownRef}>
                                <button
                                    ref={profileButtonRef}
                                    type="button"
                                    aria-label="User menu"
                                    aria-expanded={dropdownOpen}
                                    aria-haspopup="true"
                                    onClick={toggleDropdown}
                                    className="flex items-center gap-2 cursor-pointer p-1 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 shrink-0"
                                >
                                    {authUser?.profile?.avatar ? (
                                        <img
                                            src={authUser.profile.avatar}
                                            alt="User Avatar"
                                            className="w-8 h-8 rounded-full object-cover"
                                        />
                                    ) : (
                                        <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-bold flex items-center justify-center text-sm">
                                            {authUser?.profile?.firstName?.charAt(0) || "U"}
                                        </div>
                                    )}
                                    <span className="font-medium text-sm text-gray-800 dark:text-gray-200 hidden sm:inline">
                                        {authUser?.profile?.firstName}
                                    </span>
                                </button>

                                {/* DROPDOWN */}
                                {dropdownOpen && (
                                    <div
                                        onKeyDown={handleDropdownKeyDown}
                                        style={{ maxHeight: `${dropdownPosition.maxHeight}px` }}
                                        className={`absolute right-0 w-56 sm:w-60 max-w-[calc(100vw-2rem)] bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 z-50 flex flex-col overflow-hidden max-h-[calc(100dvh-5rem)] max-h-[calc(100vh-5rem)] ${
                                            dropdownPosition.placement === "top"
                                                ? "bottom-full mb-2"
                                                : "top-full mt-2"
                                        }`}
                                    >
                                        <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-750 shrink-0">
                                            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                {authUser?.profile?.firstName} {authUser?.profile?.lastName}
                                            </p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">{role}</p>
                                        </div>

                                        <div
                                            ref={dropdownLinksRef}
                                            className="overflow-y-auto overflow-x-hidden min-h-0 flex-auto py-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300 dark:[&::-webkit-scrollbar-thumb]:bg-gray-600 hover:[&::-webkit-scrollbar-thumb]:bg-gray-400 dark:hover:[&::-webkit-scrollbar-thumb]:bg-gray-500 [&::-webkit-scrollbar-track]:bg-transparent"
                                            style={{ scrollbarWidth: "thin", scrollbarColor: "#d1d5db transparent" }}
                                        >
                                            {dashboardMeta[role] && (() => {
                                                const Icon = dashboardMeta[role].icon;
                                                return (
                                                    <Link
                                                        to={dashboardMeta[role].path}
                                                        onClick={() => setDropdownOpen(false)}
                                                        onFocus={(e) => scrollIntoViewIfNeeded(e.currentTarget)}
                                                        className="flex md:hidden items-center gap-2 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 font-medium transition-colors"
                                                    >
                                                        {Icon && <Icon size={16} />}
                                                        {dashboardMeta[role].name}
                                                    </Link>
                                                );
                                            })()}

                                            {computedUserLinks.map((item) => {
                                                const Icon = item.icon;
                                                return (
                                                    <Link
                                                        key={item.path + item.name}
                                                        to={item.path}
                                                        onClick={() => setDropdownOpen(false)}
                                                        onFocus={(e) => scrollIntoViewIfNeeded(e.currentTarget)}
                                                        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                                                    >
                                                        {Icon && <Icon size={16} />}
                                                        {item.name}
                                                    </Link>
                                                );
                                            })}

                                            {!(user?.isScannerAccount || role === "scanner") && (
                                                <>
                                                    <Link
                                                        to="/profile"
                                                        onClick={() => setDropdownOpen(false)}
                                                        onFocus={(e) => scrollIntoViewIfNeeded(e.currentTarget)}
                                                        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                                                    >
                                                        <ProfileIcon size={16} />
                                                        {t("nav.profile")}
                                                    </Link>

                                                    <Link
                                                        to="/settings"
                                                        onClick={() => setDropdownOpen(false)}
                                                        onFocus={(e) => scrollIntoViewIfNeeded(e.currentTarget)}
                                                        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                                                    >
                                                        <SettingsIcon size={16} />
                                                        {t("nav.settings")}
                                                    </Link>
                                                </>
                                            )}
                                        </div>

                                        <div className="border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDropdownOpen(false);
                                                    logoutHandler();
                                                }}
                                                onFocus={(e) => scrollIntoViewIfNeeded(e.currentTarget)}
                                                className="flex items-center gap-2 w-full text-left px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer transition-colors"
                                            >
                                                <LogoutIcon size={16} />
                                                {t("nav.signOut", "Sign Out")}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* MOBILE TOGGLE */}
                    <button
                        ref={mobileToggleRef}
                        type="button"
                        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
                        aria-expanded={open}
                        className="md:hidden p-1.5 sm:p-2 rounded-md text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer shrink-0"
                        onClick={() => setOpen(!open)}
                    >
                        {open ? <CloseIcon /> : <MenuIcon />}
                    </button>
                </div>
            </div>

            {/* MOBILE MENU */}
            {open && (
                <div
                    ref={mobileMenuRef}
                    className="md:hidden bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 px-4 sm:px-6 py-4 flex flex-col gap-2 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain shadow-lg"
                >
                    {[...desktopNavLinks, ...mobileNavLinks].map((link) => (
                        <Link
                            key={link.path + link.name}
                            to={link.path}
                            onClick={() => setOpen(false)}
                            className="px-3 py-2 rounded-md hover:bg-purple-50 dark:hover:bg-purple-950/40 text-gray-700 dark:text-gray-200 text-sm font-medium"
                        >
                            <span className="flex items-center gap-2">
                                {link.icon ? <link.icon size={16} /> : null}
                                {link.name}
                            </span>
                        </Link>
                    ))}
                    {!isAuth && (
                        <div className="flex items-center gap-2 pt-3 mt-1 border-t border-gray-200 dark:border-gray-800">
                            <Link
                                to="/auth/signin"
                                onClick={() => setOpen(false)}
                                className="flex-1 text-center px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                            >
                                {t("nav.signIn")}
                            </Link>
                            <Link
                                to="/auth/signup"
                                onClick={() => setOpen(false)}
                                className="flex-1 text-center px-3 py-2 rounded-lg bg-linear-to-r from-purple-600 to-pink-600 text-white text-sm font-medium shadow-xs"
                            >
                                {t("nav.signUp")}
                            </Link>
                        </div>
                    )}
                    {isAuth && (
                        <>
                            {!(user?.isScannerAccount || role === "scanner") && (
                                <>
                                    <Link
                                        to="/profile"
                                        onClick={() => setOpen(false)}
                                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-purple-50 dark:hover:bg-purple-950/40 border-t border-gray-200 dark:border-gray-800 mt-2"
                                    >
                                        <ProfileIcon size={16} />
                                        {t("nav.profile")}
                                    </Link>
                                    <Link
                                        to="/settings"
                                        onClick={() => setOpen(false)}
                                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-purple-50 dark:hover:bg-purple-950/40"
                                    >
                                        <SettingsIcon size={16} />
                                        {t("nav.settings")}
                                    </Link>
                                </>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    logoutHandler();
                                }}
                                className={`flex items-center gap-2 w-full text-left px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer ${
                                    user?.isScannerAccount || role === "scanner"
                                        ? "border-t border-gray-200 dark:border-gray-800 mt-2"
                                        : ""
                                }`.trim()}
                            >
                                <LogoutIcon size={16} />
                                {t("nav.signOut", "Sign Out")}
                            </button>
                        </>
                    )}
                </div>
            )}
        </header>
    );
}