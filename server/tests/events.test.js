import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Event from "../src/models/Event.js";
import User from "../src/models/User.js";
import connectDB from "../src/config/db.js";

let testOrganizer;

test.before(async () => {
    await connectDB();
    testOrganizer = await User.create({
        userId: "org_event_test_" + Date.now(),
        email: `org_${Date.now()}@test-events.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Jane", lastName: "Organizer" },
    });
});

test.after(async () => {
    await Event.deleteMany({ organizer: testOrganizer?._id });
    await User.deleteMany({ email: /@test-events\.com$/ });
    await mongoose.connection.close();
});

test("Events: Auto-generates unique slug on creation", async () => {
    const event1 = await Event.create({
        organizer: testOrganizer._id,
        title: "Annual Developers Summit 2026",
        description: "The premier developer gathering.",
        date: new Date(Date.now() + 86400000 * 30),
        time: "10:00 AM",
        categories: ["Technology"],
        tickets: [
            { name: "General Pass", price: 50, quantity: 100, sold: 0 },
        ],
    });

    assert.ok(event1.slug, "Event should have a slug generated");
    assert.equal(event1.slug, "annual-developers-summit-2026");

    // Second event with same title should resolve slug collision
    const event2 = await Event.create({
        organizer: testOrganizer._id,
        title: "Annual Developers Summit 2026",
        description: "Duplicate title event.",
        date: new Date(Date.now() + 86400000 * 60),
        time: "10:00 AM",
        categories: ["Technology"],
        tickets: [
            { name: "General Pass", price: 50, quantity: 100, sold: 0 },
        ],
    });

    assert.ok(event2.slug, "Second event should have slug");
    assert.notEqual(event1.slug, event2.slug, "Slugs must be distinct");
    assert.match(event2.slug, /^annual-developers-summit-2026-\d+$/);
});

test("Events: Query by ObjectId or slug", async () => {
    const event = await Event.create({
        organizer: testOrganizer._id,
        title: "Design Workshop 2026",
        description: "Hands-on UI/UX workshop.",
        date: new Date(Date.now() + 86400000 * 15),
        time: "02:00 PM",
        categories: ["Design"],
        approvalStatus: "approved",
        tickets: [{ name: "Workshop Pass", price: 25, quantity: 30, sold: 0 }],
    });

    // Query by ID
    const byId = await Event.findById(event._id);
    assert.ok(byId);
    assert.equal(byId.title, "Design Workshop 2026");

    // Query by Slug
    const bySlug = await Event.findOne({ slug: event.slug });
    assert.ok(bySlug);
    assert.equal(bySlug._id.toString(), event._id.toString());
});

test("Events: Approval flow and soft delete", async () => {
    const event = await Event.create({
        organizer: testOrganizer._id,
        title: "Community Meetup",
        description: "Local meet.",
        date: new Date(Date.now() + 86400000 * 5),
        time: "06:00 PM",
        categories: ["Community"],
        approvalStatus: "pending",
        tickets: [{ name: "Free RSVP", price: 0, quantity: 50, sold: 0 }],
    });

    assert.equal(event.approvalStatus, "pending");

    // Approve event
    event.approvalStatus = "approved";
    await event.save();
    assert.equal(event.approvalStatus, "approved");

    // Soft delete
    event.isDeleted = true;
    await event.save();
    assert.equal(event.isDeleted, true);
});

test("Events: parseSemanticEventFilters converts semantic path segments to req.query", async () => {
    const { parseSemanticEventFilters } = await import("../src/routes/event.routes.js");

    const req = {
        params: ["search/tech%20conference/category/technology/tag/web/sortBy/popular/page/2/date/from/2026-10-01/to/2026-10-15"],
        query: {},
    };
    let nextCalled = false;
    parseSemanticEventFilters(req, {}, () => {
        nextCalled = true;
    });

    assert.ok(nextCalled, "next() must be called");
    assert.equal(req.query.search, "tech conference");
    assert.equal(req.query.category, "technology");
    assert.equal(req.query.tag, "web");
    assert.equal(req.query.sortBy, "popular");
    assert.equal(req.query.page, "2");
    assert.equal(req.query.dateFrom, "2026-10-01");
    assert.equal(req.query.dateTo, "2026-10-15");
});
