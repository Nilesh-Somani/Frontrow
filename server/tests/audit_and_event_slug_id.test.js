import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import connectDB from "../src/config/db.js";
import AuditLog from "../src/models/AuditLog.js";
import Event from "../src/models/Event.js";
import User from "../src/models/User.js";
import { auditLogger, resolveValidObjectId } from "../src/middleware/audit.middleware.js";
import { getEventById } from "../src/controllers/event.controller.js";

let seededUser;
let seededEvent;

test.before(async () => {
    await connectDB();

    seededUser = await User.create({
        userId: `audit_slug_user_${Date.now()}`,
        email: `audit_slug_${Date.now()}@test-audit.com`,
        password: "hashedpassword",
        role: "organizer",
        profile: { firstName: "Audit", lastName: "Tester" },
    });

    seededEvent = await Event.create({
        organizer: seededUser._id,
        title: "Global AI Builders Conference 2026",
        description: "Testing composite slug--id lookups.",
        date: new Date(Date.now() + 86400000 * 10),
        time: "10:00 AM",
        eventType: "public",
        approvalStatus: "approved",
        tickets: [{ name: "Standard", price: 0, quantity: 50, sold: 0 }],
    });
});

test.after(async () => {
    if (seededUser?._id) {
        await AuditLog.deleteMany({ userId: seededUser._id });
        await Event.deleteMany({ organizer: seededUser._id });
        await User.deleteMany({ _id: seededUser._id });
    }
    await mongoose.connection.close();
});

test("resolveValidObjectId: ignores non-ObjectId slugs/usernames and extracts ObjectId from composite slug--id", () => {
    const validId = "65f1a2b3c4d5e6f7a8b9c0d1";

    assert.equal(resolveValidObjectId("global-ai-builders-conference-2026"), null);
    assert.equal(resolveValidObjectId("seeduser01"), null);
    assert.equal(resolveValidObjectId(""), null);
    assert.equal(resolveValidObjectId(null), null);
    assert.equal(resolveValidObjectId(validId), validId);
    assert.equal(
        resolveValidObjectId(`global-ai-builders-conference-2026--${validId}`),
        validId
    );
});

test("auditLogger: safely persists AuditLog without CastError on slug, username, and composite slug--id requests", async () => {
    const validEventId = seededEvent._id.toString();

    const runMiddleware = (reqOverrides) =>
        new Promise((resolve) => {
            const req = {
                method: "GET",
                path: "/api/events/global-ai-builders-conference-2026",
                originalUrl: "/api/events/global-ai-builders-conference-2026",
                params: {},
                query: {},
                user: { _id: seededUser._id, role: seededUser.role },
                ip: "127.0.0.1",
                get: () => "node-test-agent",
                ...reqOverrides,
            };
            const res = {
                statusCode: 200,
                send(payload) {
                    return payload;
                },
            };
            auditLogger(req, res, () => {
                res.send({ ok: true });
                // Allow non-blocking AuditLog.create promise a short tick to settle
                setTimeout(resolve, 150);
            });
        });

    // 1. Slug param like global-ai-builders-conference-2026 must not fail ObjectId cast
    await runMiddleware({
        path: "/api/events/global-ai-builders-conference-2026",
        originalUrl: "/api/events/global-ai-builders-conference-2026",
        params: { id: "global-ai-builders-conference-2026" },
    });

    // 2. Username param like seeduser01 must not fail ObjectId cast
    await runMiddleware({
        path: "/api/users/profile/seeduser01",
        originalUrl: "/api/users/profile/seeduser01",
        params: { identifier: "seeduser01" },
    });

    // 3. Composite slug--id extracts trailing ObjectId into AuditLog.resourceId
    const compositeParam = `${seededEvent.slug}--${validEventId}`;
    await runMiddleware({
        path: `/api/events/${compositeParam}`,
        originalUrl: `/api/events/${compositeParam}`,
        params: { id: compositeParam },
    });

    const logs = await AuditLog.find({ userId: seededUser._id }).sort({ createdAt: 1 }).lean();
    assert.equal(logs.length, 3, "All 3 audit logs must persist without CastError");

    const slugLog = logs.find((l) => l.details?.resourceId === "global-ai-builders-conference-2026");
    assert.ok(slugLog, "Slug audit log should record raw identifier inside details.resourceId");
    assert.equal(slugLog.resourceId, null);

    const userLog = logs.find((l) => l.details?.resourceId === "seeduser01");
    assert.ok(userLog, "Username audit log should record raw username inside details.resourceId");
    assert.equal(userLog.resourceId, null);

    const compositeLog = logs.find((l) => l.details?.resourceId === compositeParam);
    assert.ok(compositeLog, "Composite slug--id audit log should persist");
    assert.equal(compositeLog.resourceId?.toString(), validEventId);
});

test("getEventById: resolves raw ObjectId, slug, and composite <slug>--<id> seamlessly", async () => {
    const callGetEventById = async (paramId) => {
        let statusCode = 200;
        let payload = null;
        const req = { params: { id: paramId }, user: null };
        const res = {
            status(code) {
                statusCode = code;
                return this;
            },
            json(body) {
                payload = body;
                return this;
            },
        };
        await getEventById(req, res);
        return { statusCode, payload };
    };

    const byId = await callGetEventById(seededEvent._id.toString());
    assert.equal(byId.statusCode, 200);
    assert.equal(byId.payload?.data?.event?._id?.toString(), seededEvent._id.toString());

    const bySlug = await callGetEventById(seededEvent.slug);
    assert.equal(bySlug.statusCode, 200);
    assert.equal(bySlug.payload?.data?.event?._id?.toString(), seededEvent._id.toString());

    const byComposite = await callGetEventById(`any-display-slug--${seededEvent._id.toString()}`);
    assert.equal(byComposite.statusCode, 200);
    assert.equal(byComposite.payload?.data?.event?._id?.toString(), seededEvent._id.toString());
});
