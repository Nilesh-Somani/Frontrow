import { useEffect, useRef, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    fetchNotifications,
    fetchUnreadCount,
    notificationReceived,
    markAsRead,
    markAllAsRead,
    deleteNotification,
} from "../store/notifications/notificationsSlice";
import api from "../api/axios";
import { getAuthToken } from "../utils/storage";
import { buildNotificationsStreamUrl } from "../utils/notificationUrl";

export const useNotifications = () => {
    const dispatch = useDispatch();
    const { user } = useSelector((state) => state.auth);
    const { items, unreadCount, loading, error } = useSelector(
        (state) => state.notifications
    );

    const eventSourceRef = useRef(null);

    // Initial fetch of notifications and unread count
    useEffect(() => {
        if (user) {
            dispatch(fetchNotifications({ limit: 15 }));
            dispatch(fetchUnreadCount());
        }
    }, [dispatch, user]);

    // Establish SSE stream connection using a short-lived single-use ticket
    useEffect(() => {
        const token = getAuthToken();
        if (!user || !token) return;

        const rawApiUrl =
            import.meta.env.VITE_API_URL ||
            (import.meta.env.PROD && typeof window !== "undefined"
                ? window.location.origin
                : "http://localhost:5000");

        let cancelled = false;
        let retryTimer = null;
        let retryAttempt = 0;

        const handleIncomingNotification = (e) => {
            try {
                const data = JSON.parse(e.data);
                if (data) {
                    const notif = data.notification || data;
                    dispatch(notificationReceived(notif));
                }
            } catch {
                // ignore malformed data
            }
        };

        const connectStream = async () => {
            if (cancelled) return;
            try {
                const res = await api.post("/notifications/stream-ticket");
                if (cancelled) return;

                const ticket = res?.data?.data?.ticket || res?.data?.ticket || "";
                if (!ticket) return;

                const streamUrl = buildNotificationsStreamUrl(rawApiUrl, ticket);
                const es = new EventSource(streamUrl, { withCredentials: true });
                eventSourceRef.current = es;

                es.addEventListener("connected", () => {
                    retryAttempt = 0;
                });

                es.addEventListener("notification", handleIncomingNotification);
                es.addEventListener("message", handleIncomingNotification);

                es.onerror = () => {
                    es.close();
                    if (eventSourceRef.current === es) {
                        eventSourceRef.current = null;
                    }
                    if (!cancelled && retryAttempt < 3) {
                        const delayMs = Math.min(30000, 3000 * Math.pow(2, retryAttempt));
                        retryAttempt += 1;
                        retryTimer = setTimeout(connectStream, delayMs);
                    }
                };
            } catch {
                // fallback gracefully
            }
        };

        connectStream();

        return () => {
            cancelled = true;
            if (retryTimer) {
                clearTimeout(retryTimer);
            }
            if (eventSourceRef.current) {
                eventSourceRef.current.close();
                eventSourceRef.current = null;
            }
        };
    }, [dispatch, user]);

    // WebRTC signaling integration helper
    const sendWebRtcSignal = useCallback(async (roomOrPayload, signalOrOptions) => {
        try {
            let payload;
            if (typeof roomOrPayload === "object" && roomOrPayload !== null) {
                const { room = "global", targetPeerId, type, signalData, signal } = roomOrPayload;
                payload = {
                    room,
                    targetPeerId,
                    type: type || signal?.type || "signal",
                    signalData: signalData !== undefined ? signalData : signal,
                };
            } else {
                const room = roomOrPayload || "global";
                if (
                    typeof signalOrOptions === "object" &&
                    signalOrOptions !== null &&
                    ("type" in signalOrOptions ||
                        "signalData" in signalOrOptions ||
                        "targetPeerId" in signalOrOptions)
                ) {
                    payload = {
                        room,
                        targetPeerId: signalOrOptions.targetPeerId,
                        type: signalOrOptions.type || "signal",
                        signalData:
                            signalOrOptions.signalData !== undefined
                                ? signalOrOptions.signalData
                                : signalOrOptions,
                    };
                } else {
                    payload = {
                        room,
                        type: signalOrOptions?.type || "signal",
                        signalData: signalOrOptions,
                    };
                }
            }

            const { data } = await api.post("/notifications/signal", payload);
            return data.data;
        } catch {
            return null;
        }
    }, []);

    const markRead = useCallback(
        (id) => dispatch(markAsRead(id)),
        [dispatch]
    );

    const markAllRead = useCallback(
        () => dispatch(markAllAsRead()),
        [dispatch]
    );

    const remove = useCallback(
        (id) => dispatch(deleteNotification(id)),
        [dispatch]
    );

    return {
        notifications: items,
        unreadCount,
        loading,
        error,
        markRead,
        markAllRead,
        remove,
        sendWebRtcSignal,
    };
};

export default useNotifications;
