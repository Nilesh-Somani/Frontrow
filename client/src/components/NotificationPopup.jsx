import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { markAsRead, markAllAsRead } from "../store/notifications/notificationsSlice";
import { usePreferences } from "../hooks/usePreferences";
import { formatDate } from "../utils/timezone";
import Tooltip from "../ui/Tooltip";

export default function NotificationPopup({ open, onClose }) {
    const ref = useRef(null);
    const navigate = useNavigate();
    const dispatch = useDispatch();

    const { timezone, language } = usePreferences();

    const { items: notifications, unreadCount } = useSelector(
        (state) => state.notifications
    );

    // outside click close
    useEffect(() => {
        function handleClick(e) {
            if (ref.current && !ref.current.contains(e.target)) {
                onClose();
            }
        }

        if (open) {
            document.addEventListener("mousedown", handleClick);
        }

        return () => {
            document.removeEventListener("mousedown", handleClick);
        };
    }, [open, onClose]);

    if (!open) return null;

    const getSafeActionDestination = (n) => {
        let dest = "";
        if (n?.action?.type === "internal-navigation" && typeof n.action?.destination === "string") {
            dest = n.action.destination.trim();
        } else if (typeof n?.data?.link === "string") {
            dest = n.data.link.trim();
        } else if (typeof n?.data?.url === "string") {
            dest = n.data.url.trim();
        }

        // Security check: Must start with '/' and not '//', no javascript:, no http(s):
        if (
            !dest ||
            !dest.startsWith("/") ||
            dest.startsWith("//") ||
            dest.toLowerCase().includes("javascript:") ||
            dest.toLowerCase().includes("http:") ||
            dest.toLowerCase().includes("https:")
        ) {
            return null;
        }

        return dest;
    };

    const handleItemClick = (n) => {
        if (!n.isRead && n._id) {
            dispatch(markAsRead(n._id));
        }
        const destination = getSafeActionDestination(n);
        if (destination) {
            navigate(destination);
            onClose();
        }
    };

    const handleMarkSingleRead = (e, n) => {
        e.stopPropagation();
        if (!n.isRead && n._id) {
            dispatch(markAsRead(n._id));
        }
    };

    const formatTimeAgo = (dateStr) => {
        if (!dateStr) return "";
        const diff = Math.floor((new Date() - new Date(dateStr)) / 1000);
        if (diff < 60) return "just now";
        if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} hour${Math.floor(diff / 3600) > 1 ? "s" : ""} ago`;
        return formatDate(dateStr, timezone, language);
    };

    return (
        <div
            ref={ref}
            className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 z-50 overflow-hidden"
        >
            <div className="p-4 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-gray-900 dark:text-gray-100">Notifications</h3>
                    {unreadCount > 0 && (
                        <span className="bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 text-xs px-2 py-0.5 rounded-full font-medium">
                            {unreadCount} unread
                        </span>
                    )}
                </div>
                {unreadCount > 0 && (
                    <button
                        type="button"
                        onClick={() => dispatch(markAllAsRead())}
                        className="text-xs text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-medium cursor-pointer"
                    >
                        Mark all read
                    </button>
                )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700/60">
                {notifications.length === 0 ? (
                    <div className="p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                        No notifications yet.
                    </div>
                ) : (
                    notifications.map((n) => {
                        const destination = getSafeActionDestination(n);
                        const isActionable = Boolean(destination);

                        return (
                            <div
                                key={n._id}
                                onClick={() => handleItemClick(n)}
                                onKeyDown={(e) => {
                                    if (isActionable && (e.key === "Enter" || e.key === " ")) {
                                        e.preventDefault();
                                        handleItemClick(n);
                                    }
                                }}
                                role={isActionable ? "button" : undefined}
                                tabIndex={isActionable ? 0 : undefined}
                                className={`p-4 transition-colors flex items-start gap-3 ${
                                    isActionable
                                        ? "cursor-pointer hover:bg-purple-50/70 dark:hover:bg-purple-950/40 focus:outline-none focus:bg-purple-50/70 dark:focus:bg-purple-950/40 focus:ring-1 focus:ring-inset focus:ring-purple-400"
                                        : "cursor-default hover:bg-gray-50/60 dark:hover:bg-gray-700/40"
                                } ${!n.isRead ? "bg-purple-50/40 dark:bg-purple-950/30" : "bg-white dark:bg-gray-800"}`}
                            >
                                <div
                                    className={`w-2 h-2 rounded-full mt-2 shrink-0 ${
                                        !n.isRead ? "bg-purple-600 dark:bg-purple-400" : "bg-gray-300 dark:bg-gray-600"
                                    }`}
                                />
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-1">
                                        <p
                                            className={`text-sm ${
                                                !n.isRead
                                                    ? "font-semibold text-gray-900 dark:text-gray-100"
                                                    : "text-gray-700 dark:text-gray-300"
                                            }`}
                                        >
                                            {n.title}
                                        </p>
                                        <div className="flex items-center gap-1.5 shrink-0 ml-1">
                                            {!n.isRead && (
                                                <Tooltip content="Mark as read" variant="default" placement="top">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleMarkSingleRead(e, n)}
                                                        className="text-[11px] text-purple-600 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 font-medium px-1.5 py-0.5 rounded hover:bg-purple-100/60 dark:hover:bg-purple-900/40 transition cursor-pointer"
                                                        aria-label="Mark as read"
                                                    >
                                                        Mark as read
                                                    </button>
                                                </Tooltip>
                                            )}
                                            {isActionable && (
                                                <span className="text-purple-600 dark:text-purple-400 font-medium text-xs">
                                                    →
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5 line-clamp-2">
                                        {n.message}
                                    </p>
                                    <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">
                                        {formatTimeAgo(n.createdAt)}
                                    </p>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}