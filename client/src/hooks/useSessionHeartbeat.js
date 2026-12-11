import { useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import axios from "../api/axios";
import { getHeartbeatTimestamp, setHeartbeatTimestamp } from "../utils/storage";

const HEARTBEAT_INTERVAL_MS = 120_000; // 2 minutes
const HEARTBEAT_COOLDOWN_MS = 110_000; // prevent duplicate heartbeats across tabs
const CHANNEL_NAME = "app_session_heartbeat_channel";

/**
 * Lightweight, non-aggressive session heartbeat hook.
 * Coordinates across multiple browser tabs via BroadcastChannel and sessionStorage
 * to ensure only one tab sends the heartbeat touch.
 * Automatically stops on unmount, page unload, or logout.
 */
export function useSessionHeartbeat() {
    const authUser = useSelector((state) => state.auth?.user);
    const channelRef = useRef(null);

    useEffect(() => {
        if (!authUser) return;

        let isRunning = true;

        if (typeof BroadcastChannel !== "undefined") {
            try {
                channelRef.current = new BroadcastChannel(CHANNEL_NAME);
            } catch {
                channelRef.current = null;
            }
        }

        const sendHeartbeat = async () => {
            if (!isRunning) return;
            const now = Date.now();
            const lastTs = getHeartbeatTimestamp();

            // If another tab performed a heartbeat recently, skip
            if (now - lastTs < HEARTBEAT_COOLDOWN_MS) {
                return;
            }

            // Claim the heartbeat slot
            setHeartbeatTimestamp(now);
            try {
                channelRef.current?.postMessage({ type: "HEARTBEAT_SENT", timestamp: now });
            } catch {
                // Ignore channel errors
            }

            try {
                await axios.post("/users/sessions/heartbeat");
            } catch {
                // Silently swallow background heartbeat errors (e.g. offline/network)
            }
        };

        // Run an initial touch after a brief startup delay (15s), then every 2 mins
        const initialTimer = setTimeout(() => {
            sendHeartbeat();
        }, 15_000);

        const intervalId = setInterval(() => {
            sendHeartbeat();
        }, HEARTBEAT_INTERVAL_MS);

        return () => {
            isRunning = false;
            clearTimeout(initialTimer);
            clearInterval(intervalId);
            if (channelRef.current) {
                try {
                    channelRef.current.close();
                } catch {
                    // Ignore
                }
                channelRef.current = null;
            }
        };
    }, [authUser]);
}

export default useSessionHeartbeat;
