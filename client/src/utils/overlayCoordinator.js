/**
 * Shared module-level active-overlay coordinator.
 *
 * Ensures mutual exclusion across floating overlays (Dropdown, DatePicker,
 * TimePicker, MultiSelect, Tooltip, GlobalTooltip) so opening one cleanly
 * dismisses any other active floating overlay.
 */

const registeredOverlays = new Map();

/**
 * Registers an open overlay's close callback and immediately closes all
 * other active overlays.
 *
 * @param {string} id - Unique overlay instance ID
 * @param {Function} closeFn - Callback that closes this overlay
 */
export function notifyOverlayOpened(id, closeFn) {
    if (!id) return;
    for (const [otherId, otherClose] of Array.from(registeredOverlays.entries())) {
        if (otherId !== id) {
            registeredOverlays.delete(otherId);
            if (typeof otherClose === "function") {
                try {
                    otherClose();
                } catch {
                    // Ignore stale close errors
                }
            }
        }
    }
    if (typeof closeFn === "function") {
        registeredOverlays.set(id, closeFn);
    }
}

/**
 * Unregisters an overlay when it closes or unmounts.
 *
 * @param {string} id - Unique overlay instance ID
 */
export function notifyOverlayClosed(id) {
    if (!id) return;
    registeredOverlays.delete(id);
}

/**
 * Closes all currently registered open overlays.
 */
export function closeAllOverlays() {
    const entries = Array.from(registeredOverlays.entries());
    registeredOverlays.clear();
    for (const [, closeFn] of entries) {
        if (typeof closeFn === "function") {
            try {
                closeFn();
            } catch {
                // Ignore stale close errors
            }
        }
    }
}
