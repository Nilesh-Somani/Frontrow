import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import Notification from "../src/models/Notification.js";
import connectDB from "../src/config/db.js";
import {
    getMe,
    getPublicProfile,
    updateProfile,
    updateOrganizerProfile,
    updateSettings,
} from "../src/controllers/user.controller.js";
import { validateUserProfile } from "../src/middleware/validation.middleware.js";

test.before(async () => {
    await connectDB();
});

test.after(async () => {
    const testUsers = await User.find({ email: /@test-profile\.com$/ }, { _id: 1 });
    const userIds = testUsers.map((u) => u._id);
    if (userIds.length > 0) {
        await Notification.deleteMany({ recipient: { $in: userIds } });
    }
    await User.deleteMany({ email: /@test-profile\.com$/ });
    await mongoose.connection.close();
});

test("Profile: getMe returns sanitized user without password, 2FA secret, or tokenHash", async () => {
    const user = await User.create({
        userId: "profile_test_" + Date.now(),
        email: `profile_${Date.now()}@test-profile.com`,
        password: "hashedpassword123",
        role: "user",
        profile: {
            firstName: "Alice",
            lastName: "Smith",
            bio: "Attendee bio",
        },
        security: {
            twoFactorSecret: "SECRET_TOTP_KEY",
        },
        sessions: [
            {
                sessionId: "session-1",
                tokenHash: "super_secret_token_hash",
                browser: "Chrome",
            },
        ],
    });

    let resData = null;
    let resStatus = null;
    const req = { user: { _id: user._id } };
    const res = {
        status: (code) => {
            resStatus = code;
            return {
                json: (data) => {
                    resData = data;
                },
            };
        },
    };

    await getMe(req, res, () => {});

    assert.equal(resStatus, 200);
    assert.ok(resData.success);
    assert.equal(resData.data.profile.firstName, "Alice");
    assert.equal(resData.data.password, undefined, "Password must not be returned");
    assert.equal(resData.data.security?.twoFactorSecret, undefined, "2FA secret must not be returned");
    assert.equal(resData.data.sessions[0].tokenHash, undefined, "tokenHash must not be returned");
});

test("Profile: updateProfile saves all common fields, address, and marks status completed", async () => {
    const user = await User.create({
        userId: "profile_update_" + Date.now(),
        email: `profile_up_${Date.now()}@test-profile.com`,
        password: "hashedpassword123",
        role: "user",
        profile: {
            firstName: "Bob",
            lastName: "Builder",
        },
    });

    let resData = null;
    const req = {
        user: { _id: user._id },
        body: {
            firstName: "Robert",
            middleName: "James",
            lastName: "Builder",
            phone: "+1 555-012345",
            bio: "Renowned structural organizer and event attendee",
            website: "https://robertbuilder.com",
            avatar: "https://example.com/avatar.jpg",
            address: {
                street: "456 Innovation Way",
                city: "San Francisco",
                state: "CA",
                zipCode: "94105",
                country: "United States",
            },
        },
    };
    const res = {
        status: () => ({
            json: (data) => {
                resData = data;
            },
        }),
    };

    await updateProfile(req, res, () => {});

    assert.ok(resData);
    assert.equal(resData.data.profile.firstName, "Robert");
    assert.equal(resData.data.profile.middleName, "James");
    assert.equal(resData.data.profile.website, "https://robertbuilder.com");
    assert.equal(resData.data.profile.avatar, "https://example.com/avatar.jpg");
    assert.equal(resData.data.profile.address.city, "San Francisco");
    assert.equal(resData.data.profile.address.country, "United States");
    assert.equal(resData.data.profileStatus, "completed");

    // Verify DB persistence
    const reloaded = await User.findById(user._id);
    assert.equal(reloaded.profile.firstName, "Robert");
    assert.equal(reloaded.profile.address.city, "San Francisco");
    assert.equal(reloaded.profile.address.zipCode, "94105");
    assert.equal(reloaded.profileStatus, "completed");
});

test("Profile: Privacy controls persist without exposing sensitive data", async () => {
    const user = await User.create({
        userId: "profile_priv_" + Date.now(),
        email: `profile_priv_${Date.now()}@test-profile.com`,
        password: "hashedpassword123",
        role: "user",
        profile: { firstName: "Charlie", lastName: "Brown" },
        privacy: { isProfilePublic: true, showEmail: false, showPhone: false },
    });

    let resData = null;
    const req = {
        user: { _id: user._id },
        body: {
            privacy: {
                isProfilePublic: false,
                showEmail: true,
                showPhone: true,
            },
        },
    };
    const res = {
        status: () => ({
            json: (data) => {
                resData = data;
            },
        }),
    };

    await updateSettings(req, res, () => {});

    assert.ok(resData);
    assert.equal(resData.data.privacy.isProfilePublic, false);
    assert.equal(resData.data.privacy.showEmail, true);
    assert.equal(resData.data.privacy.showPhone, true);

    // Verify DB persistence
    const reloaded = await User.findById(user._id);
    assert.equal(reloaded.privacy.isProfilePublic, false);
    assert.equal(reloaded.privacy.showEmail, true);
    assert.equal(reloaded.privacy.showPhone, true);
});

test("Profile: Organizer profile completion detection and persistence", async () => {
    const user = await User.create({
        userId: "org_profile_" + Date.now(),
        email: `org_${Date.now()}@test-profile.com`,
        password: "hashedpassword123",
        role: "organizer",
        profile: { firstName: "Diana", lastName: "Prince" },
        organizerProfile: {
            businessInfo: {
                businessName: "",
                phone: "",
                address: "",
            },
            isCompleted: false,
            status: "pending",
        },
    });

    // Verify getMe triggers incomplete notification
    let getMeRes = null;
    await getMe(
        { user: { _id: user._id, role: "organizer" } },
        { status: () => ({ json: (d) => { getMeRes = d; } }) },
        () => {}
    );
    assert.ok(getMeRes);

    const notif = await Notification.findOne({
        recipient: user._id,
        type: "organizer_profile_incomplete",
    });
    assert.ok(notif, "Incomplete profile notification should be generated for organizer");

    // Now update required fields
    let updateRes = null;
    const updateReq = {
        user: { _id: user._id, role: "organizer" },
        body: {
            businessInfo: {
                businessName: "Themyscira Events LLC",
                phone: "+1 555-987654",
                address: "1 Paradise Island Blvd",
                website: "https://themysciraevents.com",
            },
        },
    };
    await updateOrganizerProfile(
        updateReq,
        { status: () => ({ json: (d) => { updateRes = d; } }) },
        () => {}
    );

    assert.ok(updateRes);
    assert.equal(updateRes.data.organizerProfile.isCompleted, true);

    // Verify notification was resolved/marked read
    const resolvedNotif = await Notification.findById(notif._id);
    assert.equal(resolvedNotif.isRead, true);

    // Verify DB persistence
    const reloaded = await User.findById(user._id);
    assert.equal(reloaded.organizerProfile.isCompleted, true);
    assert.equal(reloaded.organizerProfile.businessInfo.businessName, "Themyscira Events LLC");
});

test("Profile: Validation middleware enforces required rules", () => {
    assert.throws(
        () => {
            validateUserProfile({ body: { firstName: "   " } }, {}, () => {});
        },
        /Invalid first name/
    );

    assert.throws(
        () => {
            validateUserProfile({ body: { lastName: "" } }, {}, () => {});
        },
        /Invalid last name/
    );

    assert.throws(
        () => {
            validateUserProfile({ body: { phone: "123" } }, {}, () => {});
        },
        /Invalid phone number/
    );

    let nextCalled = false;
    validateUserProfile(
        { body: { firstName: "Valid", lastName: "Name", phone: "1234567890" } },
        {},
        () => {
            nextCalled = true;
        }
    );
    assert.ok(nextCalled, "Valid payload should pass validation");
});

test("Public Profile: GET /api/users/profile/:identifier returns strict allowlist and respects privacy toggles", async () => {
    const userA = await User.create({
        userId: "user_a_" + Date.now(),
        email: `usera_${Date.now()}@test-profile.com`,
        password: "supersecretpassword",
        role: "user",
        profile: {
            firstName: "Alice",
            lastName: "Public",
            phone: "+1 555-111222",
            bio: "Community photographer",
            website: "https://alicephoto.com",
            address: {
                street: "123 Secret St",
                city: "Seattle",
                state: "WA",
                country: "USA",
            },
        },
        privacy: {
            isProfilePublic: true,
            showEmail: false,
            showPhone: false,
        },
        security: {
            twoFactorSecret: "SECRET2FA",
        },
        sessions: [{ sessionId: "sess-1", tokenHash: "hash123" }],
    });

    const userB = await User.create({
        userId: "user_b_" + Date.now(),
        email: `userb_${Date.now()}@test-profile.com`,
        password: "supersecretpassword",
        role: "user",
        profile: { firstName: "Bob", lastName: "Viewer" },
    });

    // 1. Viewer User B requests User A public profile
    let resData = null;
    let resStatus = null;
    const reqViewer = {
        params: { identifier: userA.userId },
        user: { _id: userB._id, id: userB._id, role: "user" },
    };
    const res = {
        status: (code) => {
            resStatus = code;
            return {
                json: (data) => {
                    resData = data;
                },
            };
        },
    };

    await getPublicProfile(reqViewer, res, (err) => {
        if (err) throw err;
    });

    assert.equal(resStatus, 200);
    assert.ok(resData.data);
    const d = resData.data;

    // Allowed public fields
    assert.equal(d.userId, userA.userId);
    assert.equal(d.profile.firstName, "Alice");
    assert.equal(d.profile.lastName, "Public");
    assert.equal(d.profile.bio, "Community photographer");
    assert.equal(d.profile.website, "https://alicephoto.com");
    assert.equal(d.profile.address.city, "Seattle");
    assert.equal(d.profile.address.country, "USA");
    assert.equal(d.profile.address.street, undefined, "Street address must not be exposed in public view");

    // Hidden contact info
    assert.equal(d.email, undefined, "Email must not be exposed when showEmail is false");
    assert.equal(d.profile.phone, undefined, "Phone must not be exposed when showPhone is false");

    // Sensitive internal fields must NEVER be returned
    assert.equal(d.password, undefined, "Password must never be returned");
    assert.equal(d.security, undefined, "Security metadata must never be returned");
    assert.equal(d.sessions, undefined, "Sessions must never be returned");
    assert.equal(d.settings, undefined, "Settings/billing must never be returned");
    assert.equal(d.permissions, undefined, "Permissions must never be returned");

    // 2. Toggle privacy: show email & phone
    userA.privacy.showEmail = true;
    userA.privacy.showPhone = true;
    await userA.save();

    resData = null;
    await getPublicProfile(reqViewer, res, (err) => {
        if (err) throw err;
    });

    assert.equal(resData.data.email, userA.email, "Email should be exposed when showEmail is true");
    assert.equal(resData.data.profile.phone, "+1 555-111222", "Phone should be exposed when showPhone is true");
});

test("Public Profile: Admin hierarchy privacy normalizes role to user", async () => {
    const adminUser = await User.create({
        userId: "admin_user_" + Date.now(),
        email: `admin_${Date.now()}@test-profile.com`,
        password: "supersecretpassword",
        role: "headAdmin",
        profile: { firstName: "Supreme", lastName: "Admin" },
        privacy: { isProfilePublic: true },
    });

    let resData = null;
    const req = {
        params: { identifier: adminUser._id.toString() },
        user: null, // guest viewer
    };
    const res = {
        status: () => ({ json: (d) => { resData = d; } }),
    };

    await getPublicProfile(req, res, (err) => {
        if (err) throw err;
    });

    assert.ok(resData.data);
    assert.equal(resData.data.role, "user", "Admin role must be reported as user to protect permission hierarchy");
});

test("Public Profile: Private profile enforces 403 error for other users but allows owner", async () => {
    const privateUser = await User.create({
        userId: "priv_user_" + Date.now(),
        email: `priv_${Date.now()}@test-profile.com`,
        password: "supersecretpassword",
        role: "user",
        profile: { firstName: "Private", lastName: "Person" },
        privacy: { isProfilePublic: false },
    });

    const otherUser = await User.create({
        userId: "other_user_" + Date.now(),
        email: `other_${Date.now()}@test-profile.com`,
        password: "supersecretpassword",
        role: "user",
        profile: { firstName: "Other", lastName: "User" },
    });

    // 1. Viewer cannot access private profile
    let errorCaught = null;
    const reqOther = {
        params: { identifier: privateUser.userId },
        user: { _id: otherUser._id, id: otherUser._id, role: "user" },
    };
    await getPublicProfile(reqOther, {}, (err) => {
        errorCaught = err;
    });

    assert.ok(errorCaught);
    assert.equal(errorCaught.statusCode, 403);
    assert.match(errorCaught.message, /private/i);

    // 2. Owner can access their own profile
    let ownerResData = null;
    const reqOwner = {
        params: { identifier: privateUser.userId },
        user: { _id: privateUser._id, id: privateUser._id, role: "user" },
    };
    await getPublicProfile(reqOwner, { status: () => ({ json: (d) => { ownerResData = d; } }) }, () => {});

    assert.ok(ownerResData.data);
    assert.equal(ownerResData.data.isOwner, true);
    assert.equal(ownerResData.data.profile.firstName, "Private");
});

test("Public Profile: Missing or deleted user safely returns 404", async () => {
    // 1. Unknown user
    let notFoundErr = null;
    await getPublicProfile({ params: { identifier: "non_existent_user_9999" } }, {}, (err) => {
        notFoundErr = err;
    });
    assert.ok(notFoundErr);
    assert.equal(notFoundErr.statusCode, 404);

    // 2. Deleted user
    const deletedUser = await User.create({
        userId: "deleted_user_" + Date.now(),
        email: `deleted_${Date.now()}@test-profile.com`,
        password: "password123",
        profile: { firstName: "Ghost", lastName: "User" },
        security: { accountDeleted: true, deletedAt: new Date() },
    });

    let deletedErr = null;
    await getPublicProfile({ params: { identifier: deletedUser.userId } }, {}, (err) => {
        deletedErr = err;
    });
    assert.ok(deletedErr);
    assert.equal(deletedErr.statusCode, 404);
});

test("Public Profile: Organizer profile includes public organization details", async () => {
    const org = await User.create({
        userId: "pub_org_" + Date.now(),
        email: `puborg_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "organizer",
        profile: { firstName: "Summit", lastName: "Organizers" },
        privacy: { isProfilePublic: true, showEmail: false, showPhone: false },
        organizerProfile: {
            businessInfo: {
                businessName: "Global Tech Summits Inc",
                businessType: "Corporate Events",
                address: "500 Tech Blvd",
                website: "https://globaltechsummits.com",
            },
            eventTypes: ["Conference", "Workshop"],
            experience: "10 years in tech event production",
            isCompleted: true,
            status: "approved",
        },
    });

    let resData = null;
    await getPublicProfile(
        { params: { identifier: org.userId }, user: null },
        { status: () => ({ json: (d) => { resData = d; } }) },
        (err) => { if (err) throw err; }
    );

    assert.ok(resData.data);
    assert.equal(resData.data.role, "organizer");
    assert.ok(resData.data.organizerProfile);
    assert.equal(resData.data.organizerProfile.businessInfo.businessName, "Global Tech Summits Inc");
    assert.equal(resData.data.organizerProfile.experience, "10 years in tech event production");
    assert.deepEqual(resData.data.organizerProfile.eventTypes, ["Conference", "Workshop"]);
});

test("Security: User A cannot modify User B profile via updateProfile", async () => {
    const userA = await User.create({
        userId: "attacker_a_" + Date.now(),
        email: `attack_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "user",
        profile: { firstName: "Attacker", lastName: "Alice" },
    });

    const userB = await User.create({
        userId: "victim_b_" + Date.now(),
        email: `victim_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "user",
        profile: { firstName: "Victim", lastName: "Bob" },
    });

    // Attacker attempts to modify Victim's profile
    let resData = null;
    const req = {
        user: { _id: userA._id }, // Authenticated as User A
        body: {
            _id: userB._id,
            userId: userB.userId,
            firstName: "HackedName",
            lastName: "HackedLast",
        },
    };

    await updateProfile(req, { status: () => ({ json: (d) => { resData = d; } }) }, (err) => {
        if (err) throw err;
    });

    // Verify Victim's record is completely untouched in database
    const victimReloaded = await User.findById(userB._id);
    assert.equal(victimReloaded.profile.firstName, "Victim");
    assert.equal(victimReloaded.profile.lastName, "Bob");

    // Verify User A was the only one updated
    const attackerReloaded = await User.findById(userA._id);
    assert.equal(attackerReloaded.profile.firstName, "HackedName");
});

test("Privacy Leak Fix: Email and Phone OFF never returned in public profile API for viewer OR owner", async () => {
    const user = await User.create({
        userId: "leak_test_" + Date.now(),
        email: `leak_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "user",
        profile: {
            firstName: "Privacy",
            lastName: "Tester",
            phone: "+1 555-777888",
            bio: "Security researcher",
        },
        privacy: {
            isProfilePublic: true,
            showEmail: false,
            showPhone: false,
            profileVisibility: {
                email: false,
                phone: false,
            },
        },
    });

    const viewer = await User.create({
        userId: "external_viewer_" + Date.now(),
        email: `ext_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "user",
        profile: { firstName: "External", lastName: "Viewer" },
    });

    // 1. External viewer test
    let viewerRes = null;
    await getPublicProfile(
        {
            params: { identifier: user.userId },
            user: { _id: viewer._id, id: viewer._id, role: "user" },
        },
        { status: () => ({ json: (d) => { viewerRes = d; } }) },
        (err) => { if (err) throw err; }
    );

    assert.ok(viewerRes.data);
    assert.equal(viewerRes.data.email, undefined, "Email MUST NOT be returned in API when email visibility is OFF");
    assert.equal(viewerRes.data.profile.phone, undefined, "Phone MUST NOT be returned in API when phone visibility is OFF");

    // 2. Owner viewing their own public profile (CRITICAL PRIVACY BUG TEST: must NOT leak to owner)
    let ownerRes = null;
    await getPublicProfile(
        {
            params: { identifier: user.userId },
            user: { _id: user._id, id: user._id, role: "user" },
        },
        { status: () => ({ json: (d) => { ownerRes = d; } }) },
        (err) => { if (err) throw err; }
    );

    assert.ok(ownerRes.data);
    assert.equal(ownerRes.data.isOwner, true, "isOwner flag should be true for owner");
    assert.equal(ownerRes.data.email, undefined, "Owner preview MUST NOT leak email when visibility is OFF");
    assert.equal(ownerRes.data.profile.phone, undefined, "Owner preview MUST NOT leak phone when visibility is OFF");

    // 3. Guest (unauthenticated) viewer test
    let guestRes = null;
    await getPublicProfile(
        {
            params: { identifier: user.userId },
            user: null,
        },
        { status: () => ({ json: (d) => { guestRes = d; } }) },
        (err) => { if (err) throw err; }
    );

    assert.ok(guestRes.data);
    assert.equal(guestRes.data.email, undefined, "Guest MUST NOT receive email");
    assert.equal(guestRes.data.profile.phone, undefined, "Guest MUST NOT receive phone");
});

test("Granular Profile Visibility: Field-level toggles strictly enforced server-side", async () => {
    const user = await User.create({
        userId: "granular_" + Date.now(),
        email: `granular_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "user",
        profile: {
            firstName: "Granular",
            lastName: "User",
            phone: "+1 555-333444",
            bio: "Public bio text",
            website: "https://granular.example.com",
            avatar: "https://example.com/avatar.jpg",
            address: {
                street: "100 Confidential St",
                city: "Metropolis",
                state: "NY",
                country: "USA",
            },
        },
        privacy: {
            isProfilePublic: true,
            profileVisibility: {
                displayName: false,
                avatar: false,
                bio: false,
                location: false,
                website: false,
                email: true,
                phone: false,
            },
        },
    });

    let resData = null;
    await getPublicProfile(
        { params: { identifier: user.userId }, user: null },
        { status: () => ({ json: (d) => { resData = d; } }) },
        (err) => { if (err) throw err; }
    );

    const d = resData.data;
    assert.ok(d);

    // Display Name OFF -> Name is blanked so frontend displays username
    assert.equal(d.profile.firstName, "", "Display name OFF must return empty firstName");
    assert.equal(d.profile.lastName, "", "Display name OFF must return empty lastName");

    // Avatar OFF -> Avatar is omitted
    assert.equal(d.profile.avatar, undefined, "Avatar OFF must omit avatar");

    // Bio OFF -> Bio is omitted
    assert.equal(d.profile.bio, undefined, "Bio OFF must omit bio");

    // Location OFF -> Address is omitted
    assert.equal(d.profile.address, undefined, "Location OFF must omit address");

    // Website OFF -> Website is omitted
    assert.equal(d.profile.website, undefined, "Website OFF must omit website");

    // Email ON -> Email is returned
    assert.equal(d.email, user.email, "Email ON must return email");

    // Phone OFF -> Phone is omitted
    assert.equal(d.profile.phone, undefined, "Phone OFF must omit phone");
});

test("Granular Profile Visibility: Organizer fields strictly enforced server-side", async () => {
    const orgUser = await User.create({
        userId: "org_vis_" + Date.now(),
        email: `orgvis_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "organizer",
        profile: { firstName: "Org", lastName: "Lead" },
        organizerProfile: {
            businessInfo: {
                businessName: "Secret Org Name",
                businessType: "Corporate",
                address: "456 Private Venue Way",
                phone: "+1 555-888999",
                email: "business@secretorg.com",
                website: "https://secretorg.com",
            },
            experience: "15 years hosting secrets",
            eventTypes: ["Private Gala"],
            isCompleted: true,
            status: "approved",
        },
        privacy: {
            isProfilePublic: true,
            profileVisibility: {
                businessName: false,
                businessBio: false,
                businessLocation: false,
                businessEmail: false,
                businessPhone: false,
                businessWebsite: true,
                eventTypes: false,
            },
        },
    });

    let resData = null;
    await getPublicProfile(
        { params: { identifier: orgUser.userId }, user: null },
        { status: () => ({ json: (d) => { resData = d; } }) },
        (err) => { if (err) throw err; }
    );

    const b = resData.data.organizerProfile.businessInfo;
    assert.equal(b.businessName, undefined, "Business Name OFF must omit businessName");
    assert.equal(b.address, undefined, "Business Location OFF must omit address");
    assert.equal(b.phone, undefined, "Business Phone OFF must omit phone");
    assert.equal(b.email, undefined, "Business Email OFF must omit email");
    assert.equal(b.website, "https://secretorg.com", "Business Website ON must include website");
    assert.equal(resData.data.organizerProfile.experience, undefined, "Business Bio OFF must omit experience");
    assert.equal(resData.data.organizerProfile.eventTypes, undefined, "Event Types OFF must omit eventTypes");
});

test("Profile Privacy: Granular settings update via updateSettings and updateProfile merges and persists in DB", async () => {
    const user = await User.create({
        userId: "persist_vis_" + Date.now(),
        email: `persist_${Date.now()}@test-profile.com`,
        password: "password123",
        role: "user",
        profile: { firstName: "Persist", lastName: "Privacy" },
        privacy: {
            isProfilePublic: true,
            showEmail: false,
            showPhone: false,
        },
    });

    // 1. Update via updateSettings with partial visibility changes
    let resSettings = null;
    await updateSettings(
        {
            user: { _id: user._id },
            body: {
                privacy: {
                    profileVisibility: {
                        bio: false,
                        location: false,
                        email: true,
                    },
                },
            },
        },
        { status: () => ({ json: (d) => { resSettings = d; } }) },
        (err) => { if (err) throw err; }
    );

    assert.ok(resSettings.data.privacy.profileVisibility);
    assert.equal(resSettings.data.privacy.profileVisibility.bio, false);
    assert.equal(resSettings.data.privacy.profileVisibility.location, false);
    assert.equal(resSettings.data.privacy.profileVisibility.email, true);
    assert.equal(resSettings.data.privacy.showEmail, true, "showEmail must be synchronized with email toggle");

    // 2. Reload and verify DB persistence
    const reloaded = await User.findById(user._id);
    assert.equal(reloaded.privacy.profileVisibility.bio, false);
    assert.equal(reloaded.privacy.profileVisibility.location, false);
    assert.equal(reloaded.privacy.profileVisibility.email, true);
    assert.equal(reloaded.privacy.showEmail, true);
    // Other defaults remain preserved
    assert.equal(reloaded.privacy.profileVisibility.avatar, true);
    assert.equal(reloaded.privacy.profileVisibility.displayName, true);
});


