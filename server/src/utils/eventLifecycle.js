/**
 * Utility functions for event lifecycle, deterministic expiration calculations,
 * location name resolution, and historical booking snapshots.
 */

export function parseStartTimeToHoursMinutes(timeStr) {
    if (!timeStr || typeof timeStr !== "string") {
        return { hours: 10, minutes: 0 };
    }
    const clean = timeStr.trim();
    // 12-hour format: "10:00 AM", "2:30 pm", "12:00 AM"
    const ampmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (ampmMatch) {
        let hours = parseInt(ampmMatch[1], 10);
        const minutes = parseInt(ampmMatch[2], 10);
        const modifier = ampmMatch[3]?.toUpperCase();
        if (modifier === "PM" && hours < 12) hours += 12;
        if (modifier === "AM" && hours === 12) hours = 0;
        return {
            hours: Math.min(23, Math.max(0, hours)),
            minutes: Math.min(59, Math.max(0, minutes)),
        };
    }
    // 24-hour format: "14:30"
    const h24Match = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (h24Match) {
        const hours = parseInt(h24Match[1], 10);
        const minutes = parseInt(h24Match[2], 10);
        return {
            hours: Math.min(23, Math.max(0, hours)),
            minutes: Math.min(59, Math.max(0, minutes)),
        };
    }
    return { hours: 10, minutes: 0 };
}

export function computeCanonicalEventTimestamps(dateInput, startTimeStr, timezone = "UTC", durationHours = 2) {
    if (!dateInput) return { startsAt: null, endsAt: null };
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return { startsAt: null, endsAt: null };

    // Format YYYY, MM, DD
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth();
    const day = d.getUTCDate();
    const { hours, minutes } = parseStartTimeToHoursMinutes(startTimeStr);

    let startsAt;
    try {
        const tz = timezone || "UTC";
        const utcArbitrary = new Date(Date.UTC(year, month, day, hours, minutes, 0, 0));
        const invDate = new Date(utcArbitrary.toLocaleString("en-US", { timeZone: "UTC" }));
        const tzDate = new Date(utcArbitrary.toLocaleString("en-US", { timeZone: tz }));
        const diff = tzDate.getTime() - invDate.getTime();
        startsAt = new Date(utcArbitrary.getTime() - diff);
    } catch {
        startsAt = new Date(Date.UTC(year, month, day, hours, minutes, 0, 0));
    }

    const dur = Number(durationHours) > 0 ? Number(durationHours) : 2;
    const endsAt = new Date(startsAt.getTime() + dur * 60 * 60 * 1000);
    return { startsAt, endsAt };
}

export function getEventEndDateTime(event) {
    if (!event) return null;
    if (event.endsAt) {
        const end = new Date(event.endsAt);
        if (!isNaN(end.getTime())) return end;
    }
    if (!event.date) return null;
    const baseDate = new Date(event.date);
    if (isNaN(baseDate.getTime())) return null;

    const { hours, minutes } = parseStartTimeToHoursMinutes(event.startTime);
    const start = new Date(baseDate.getTime());
    start.setHours(hours, minutes, 0, 0);

    const duration = Number(event.durationHours) > 0 ? Number(event.durationHours) : 2;
    return new Date(start.getTime() + duration * 60 * 60 * 1000);
}

export function isEventCompleted(event, referenceDate = new Date()) {
    if (!event) return false;
    const end = getEventEndDateTime(event);
    if (!end) return false;
    return end.getTime() <= referenceDate.getTime();
}

export function resolveLocationName(event) {
    if (!event) return "Venue TBA";
    if (event.location?.mode === "online") {
        return event.location?.online?.platform || "Online Event";
    }
    const physical = event.location?.physical?.venueSnapshot;
    if (physical) {
        if (physical.name && physical.city) return `${physical.name}, ${physical.city}`;
        if (physical.name) return physical.name;
        if (physical.city) return physical.city;
        if (physical.address) return physical.address;
    }
    return event.locationName || "Venue TBA";
}

export function createHistoricalSnapshot(event) {
    if (!event) return null;
    return {
        title: event.title || "Archived Event",
        date: event.date ? new Date(event.date) : new Date(),
        startTime: event.startTime || "10:00 AM",
        timezone: event.timezone || "Asia/Kolkata",
        currency: event.currency || "INR",
        locationName: resolveLocationName(event),
        coverImage: event.images?.card?.url || event.images?.cover?.url || "",
        capturedAt: new Date(),
    };
}
