import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Notification from "../src/models/Notification.js";
import User from "../src/models/User.js";
import connectDB from "../src/config/db.js";
import { notificationService } from "../src/services/notification.service.js";
import { getMe } from "../src/controllers/user.controller.js";
import { markAsRead as markAsReadController, getNotifications as getNotificationsController } from "../src/controllers/notification.controller.js";

let testRecipient;
let testSender;

test.before(async () => {
    await connectDB();
    testRecipient = await User.create({
        userId: "notif_recip_" + Date.now(),
        email: `notif_recip_${Date.now()}@test-notif.com`,
        password: "hashedpassword",
        role: "user",
        profile: { firstName: "Receiver", lastName: "User" },
    });

    testSender = await User.create({
        userId: "notif_sender_" + Date.now(),
        email: `notif_sender_${Date.now()}@test-notif.com`,
        password: "hashedpassword",
        role: "admin",
        profile: { firstName: "Sender", lastName: "Admin" },
    });
});

test.after(async () => {
    await Notification.deleteMany({ recipient: testRecipient?._id });
    await User.deleteMany({ email: /@test-notif\.com$/ });
    await mongoose.connection.close();
});

test("Notifications: Create, mark as read, and unread count", async () => {
    const notif1 = await notificationService.sendNotification({
        recipient: testRecipient._id,
        sender: testSender._id,
        type: "booking_confirmed",
        title: "Booking Confirmed",
        message: "Your ticket has been confirmed.",
    });

    assert.ok(notif1._id, "Notification should be persisted in DB");
    assert.equal(notif1.isRead, false);

    const notif2 = await notificationService.sendNotification({
        recipient: testRecipient._id,
        sender: testSender._id,
        type: "event_approved",
        title: "Event Approved",
        message: "Your event was approved by admin.",
    });

    // Count unread
    const initialUnread = await Notification.countDocuments({
        recipient: testRecipient._id,
        isRead: false,
    });
    assert.equal(initialUnread, 2, "Unread count should be 2");

    // Mark notif1 as read
    notif1.isRead = true;
    notif1.readAt = new Date();
    await notif1.save();

    const afterReadCount = await Notification.countDocuments({
        recipient: testRecipient._id,
        isRead: false,
    });
    assert.equal(afterReadCount, 1, "Unread count should decrease to 1");
});

test("Notifications: WebRTC signaling peer tracking", () => {
    const room = "test-event-room-101";
    const peerId = "peer-" + Date.now();
    const targetPeerId = "peer-target-" + Date.now();

    const joinResult = notificationService.handleWebRtcSignal(peerId, {
        room,
        type: "join",
    });

    assert.equal(joinResult.success, true);
    assert.ok(Array.isArray(joinResult.peers));

    const offerResult = notificationService.handleWebRtcSignal(peerId, {
        room,
        targetPeerId,
        type: "offer",
        signalData: { sdp: "v=0\r\no=test" },
    });

    assert.equal(offerResult.success, true);

    const leaveResult = notificationService.handleWebRtcSignal(peerId, {
        room,
        type: "leave",
    });
    assert.equal(leaveResult.success, true);
});

test("Notifications: Actionable notification holds safe internal-navigation and rejects unsafe URLs", async () => {
    // 1. Safe internal navigation
    const safeNotif = await notificationService.sendNotification({
        recipient: testRecipient._id,
        sender: testSender._id,
        type: "system",
        title: "Profile update needed",
        message: "Please review your profile settings.",
        action: {
            type: "internal-navigation",
            destination: "/profile",
        },
    });

    assert.ok(safeNotif);
    assert.equal(safeNotif.action.type, "internal-navigation");
    assert.equal(safeNotif.action.destination, "/profile");

    // 2. Unsafe destinations (javascript:, protocol-relative, absolute external URL)
    const unsafeXss = await notificationService.sendNotification({
        recipient: testRecipient._id,
        sender: testSender._id,
        type: "system",
        title: "Malicious notification",
        message: "Click to exploit",
        action: {
            type: "internal-navigation",
            destination: "javascript:alert(document.cookie)",
        },
    });
    assert.equal(unsafeXss.action.type, "none");
    assert.equal(unsafeXss.action.destination, "");

    const unsafeExternal = await notificationService.sendNotification({
        recipient: testRecipient._id,
        sender: testSender._id,
        type: "system",
        title: "Phishing attempt",
        message: "Click to redirect",
        action: {
            type: "internal-navigation",
            destination: "https://evil-phishing.com/login",
        },
    });
    assert.equal(unsafeExternal.action.type, "none");
    assert.equal(unsafeExternal.action.destination, "");

    const unsafeProtoRel = await notificationService.sendNotification({
        recipient: testRecipient._id,
        sender: testSender._id,
        type: "system",
        title: "Protocol relative redirect",
        message: "Click to exploit",
        action: {
            type: "internal-navigation",
            destination: "//evil-phishing.com/steal",
        },
    });
    assert.equal(unsafeProtoRel.action.type, "none");
    assert.equal(unsafeProtoRel.action.destination, "");
});

test("Notifications: Daily organizer profile incomplete reminder and persistent deduplication", async () => {
    const orgUser = await User.create({
        userId: "org_dedup_" + Date.now(),
        email: `org_dedup_${Date.now()}@test-notif.com`,
        password: "hashedpassword123",
        role: "organizer",
        profile: { firstName: "Reminder", lastName: "Organizer" },
        organizerProfile: {
            businessInfo: {
                businessName: "",
                phone: "",
                address: "",
            },
            isCompleted: false,
        },
    });

    // 1. First eligible evaluation -> reminder created
    const firstReminder = await notificationService.checkAndSendOrganizerProfileReminder(orgUser);
    assert.ok(firstReminder, "Reminder should be created on first evaluation");
    assert.equal(firstReminder.type, "organizer_profile_incomplete");
    assert.equal(firstReminder.action.type, "internal-navigation");
    assert.equal(firstReminder.action.destination, "/profile");

    const countAfterFirst = await Notification.countDocuments({
        recipient: orgUser._id,
        type: "organizer_profile_incomplete",
    });
    assert.equal(countAfterFirst, 1);

    // 2. Repeated evaluation / refresh / new tab / re-login -> NO duplicate
    const secondCall = await notificationService.checkAndSendOrganizerProfileReminder(orgUser);
    assert.equal(secondCall._id.toString(), firstReminder._id.toString(), "Should return existing reminder without creating new one");

    const countAfterSecond = await Notification.countDocuments({
        recipient: orgUser._id,
        type: "organizer_profile_incomplete",
    });
    assert.equal(countAfterSecond, 1, "Duplicate notification must NOT be created within same daily period");

    // 3. Next eligible day (> 24 hours ago) while still incomplete -> one new reminder
    const yesterday = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await Notification.collection.updateOne({ _id: firstReminder._id }, { $set: { createdAt: yesterday } });

    const thirdCall = await notificationService.checkAndSendOrganizerProfileReminder(orgUser);
    assert.ok(thirdCall);
    assert.notEqual(thirdCall._id.toString(), firstReminder._id.toString(), "A new daily reminder should be created after 24 hours");

    const countAfterThird = await Notification.countDocuments({
        recipient: orgUser._id,
        type: "organizer_profile_incomplete",
    });
    assert.equal(countAfterThird, 2, "Count should now be 2 for next eligible day");

    // 4. Organizer completes required profile -> reminders stop
    orgUser.organizerProfile.businessInfo = {
        businessName: "Acme Event Org",
        phone: "+1 555-019999",
        address: "100 Market St, SF, CA",
    };
    orgUser.organizerProfile.isCompleted = true;
    await orgUser.save();

    const fourthCall = await notificationService.checkAndSendOrganizerProfileReminder(orgUser);
    assert.equal(fourthCall, null, "No reminder should be generated once profile is complete");

    const finalCount = await Notification.countDocuments({
        recipient: orgUser._id,
        type: "organizer_profile_incomplete",
    });
    assert.equal(finalCount, 2, "Total count must not increase after profile is completed");
});

test("Notifications: Marked as READ reminder persists across refresh and getMe never duplicates read reminder", async () => {
    const orgUser = await User.create({
        userId: "org_refresh_" + Date.now(),
        email: `org_refresh_${Date.now()}@test-notif.com`,
        password: "hashedpassword123",
        role: "organizer",
        profile: { firstName: "Persistent", lastName: "Organizer" },
        organizerProfile: {
            businessInfo: {
                businessName: "",
                phone: "",
                address: "",
            },
            isCompleted: false,
        },
    });

    let resJson = null;
    let resStatus = 200;
    const mockRes = {
        status: (code) => {
            resStatus = code;
            return {
                json: (data) => {
                    resJson = data;
                    return data;
                },
            };
        },
    };

    // 1. Initial page load / login triggers getMe()
    const reqGetMe1 = { user: orgUser };
    await getMe(reqGetMe1, mockRes, (err) => { if (err) throw err; });

    const notifs1 = await Notification.find({ recipient: orgUser._id });
    assert.equal(notifs1.length, 1, "Exactly one reminder created on initial evaluation");
    assert.equal(notifs1[0].isRead, false, "Initial reminder must be unread");
    const reminderId = notifs1[0]._id.toString();

    // 2. User marks the reminder as READ
    const reqMarkRead = {
        user: orgUser,
        params: { id: reminderId },
    };
    await markAsReadController(reqMarkRead, mockRes, (err) => { if (err) throw err; });
    assert.equal(resJson.statusCode, 200);
    assert.equal(resJson.data.notification.isRead, true);
    assert.equal(resJson.data.unreadCount, 0);

    // Verify DB state directly
    const inDbAfterRead = await Notification.findById(reminderId);
    assert.equal(inDbAfterRead.isRead, true, "Database record must be marked as read");
    assert.ok(inDbAfterRead.readAt, "Database record must have readAt timestamp");

    // 3. User refreshes browser: getMe() runs again
    const reqGetMe2 = { user: orgUser };
    await getMe(reqGetMe2, mockRes, (err) => { if (err) throw err; });

    // Verify DB still has exactly 1 notification, and it remains READ
    const notifsAfterRefresh = await Notification.find({ recipient: orgUser._id });
    assert.equal(notifsAfterRefresh.length, 1, "Must NOT create duplicate notification on refresh");
    assert.equal(notifsAfterRefresh[0]._id.toString(), reminderId, "Notification ID must be the same");
    assert.equal(notifsAfterRefresh[0].isRead, true, "Notification must REMAIN read after refresh");

    // 4. User refreshes browser: getNotifications() runs
    const reqGetNotifs = {
        user: orgUser,
        query: { page: 1, limit: 15 },
    };
    await getNotificationsController(reqGetNotifs, mockRes, (err) => { if (err) throw err; });
    assert.equal(resJson.statusCode, 200);
    assert.equal(resJson.data.notifications.length, 1);
    assert.equal(resJson.data.notifications[0]._id.toString(), reminderId);
    assert.equal(resJson.data.notifications[0].isRead, true, "Returned notification must be isRead: true");
    assert.equal(resJson.data.unreadCount, 0, "Unread count must be 0 after refresh");
});


