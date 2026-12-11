import test from "node:test";
import assert from "node:assert/strict";
import {
    parseStartTimeToHoursMinutes,
    getEventEndDateTime,
    isEventCompleted,
    resolveLocationName,
    createHistoricalSnapshot,
} from "../src/utils/eventLifecycle.js";

test("eventLifecycle: parseStartTimeToHoursMinutes handles AM/PM and 24-hr formats", () => {
    assert.deepEqual(parseStartTimeToHoursMinutes("10:00 AM"), { hours: 10, minutes: 0 });
    assert.deepEqual(parseStartTimeToHoursMinutes("02:30 PM"), { hours: 14, minutes: 30 });
    assert.deepEqual(parseStartTimeToHoursMinutes("12:00 AM"), { hours: 0, minutes: 0 });
    assert.deepEqual(parseStartTimeToHoursMinutes("12:00 PM"), { hours: 12, minutes: 0 });
    assert.deepEqual(parseStartTimeToHoursMinutes("18:45"), { hours: 18, minutes: 45 });
    assert.deepEqual(parseStartTimeToHoursMinutes(""), { hours: 10, minutes: 0 });
    assert.deepEqual(parseStartTimeToHoursMinutes(null), { hours: 10, minutes: 0 });
});

test("eventLifecycle: getEventEndDateTime and isEventCompleted determine expiration deterministically", () => {
    const futureDate = new Date(Date.now() + 86400000 * 5);
    const futureEvent = {
        date: futureDate,
        startTime: "10:00 AM",
        durationHours: 3,
    };
    const endFuture = getEventEndDateTime(futureEvent);
    assert.ok(endFuture instanceof Date);
    assert.equal(isEventCompleted(futureEvent), false);

    const pastDate = new Date(Date.now() - 86400000 * 5);
    const pastEvent = {
        date: pastDate,
        startTime: "09:00 AM",
        durationHours: 2,
    };
    assert.equal(isEventCompleted(pastEvent), true);
});

test("eventLifecycle: resolveLocationName handles online and physical venues", () => {
    assert.equal(
        resolveLocationName({ location: { mode: "online", online: { platform: "Zoom" } } }),
        "Zoom"
    );
    assert.equal(
        resolveLocationName({
            location: {
                mode: "physical",
                physical: { venueSnapshot: { name: "Grand Hall", city: "Chicago" } },
            },
        }),
        "Grand Hall, Chicago"
    );
    assert.equal(resolveLocationName(null), "Venue TBA");
});

test("eventLifecycle: createHistoricalSnapshot captures snapshot payload", () => {
    const event = {
        title: "Historical Summit",
        date: new Date("2026-05-01T00:00:00.000Z"),
        startTime: "11:00 AM",
        location: { mode: "online", online: { platform: "Google Meet" } },
        images: { card: { url: "https://example.com/card.jpg" } },
    };

    const snapshot = createHistoricalSnapshot(event);
    assert.equal(snapshot.title, "Historical Summit");
    assert.equal(snapshot.startTime, "11:00 AM");
    assert.equal(snapshot.locationName, "Google Meet");
    assert.equal(snapshot.coverImage, "https://example.com/card.jpg");
    assert.ok(snapshot.capturedAt instanceof Date);
});
