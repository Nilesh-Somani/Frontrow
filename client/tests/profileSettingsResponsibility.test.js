import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientSrc = path.join(__dirname, "../src");

test("Profile vs Settings: App.jsx registers explicit profile routes", () => {
    const appPath = path.join(clientSrc, "App.jsx");
    const appContent = fs.readFileSync(appPath, "utf-8");

    // Must register editable profile route
    assert.ok(
        appContent.includes('path="/profile"'),
        "App.jsx must declare /profile editable route"
    );
    assert.ok(
        appContent.includes('path="/profile/section/:section"'),
        "App.jsx must declare /profile/section/:section route"
    );

    // Must register public profile routes
    assert.ok(
        appContent.includes('path="/profile/:identifier"'),
        "App.jsx must declare /profile/:identifier public route"
    );
    assert.ok(
        appContent.includes('path="/users/profile/:identifier"'),
        "App.jsx must retain /users/profile/:identifier alias for backward compatibility"
    );
});

test("Profile vs Settings: Sidebar.jsx owns only settings domains and links to Profile", () => {
    const sidebarPath = path.join(clientSrc, "sections/UserSettings/Sidebar.jsx");
    const sidebarContent = fs.readFileSync(sidebarPath, "utf-8");

    // Only settings tabs
    assert.ok(sidebarContent.includes('id: "account"'), "Sidebar must have account tab");
    assert.ok(sidebarContent.includes('id: "notifications"'), "Sidebar must have notifications tab");
    assert.ok(sidebarContent.includes('id: "billing"'), "Sidebar must have billing tab");
    assert.ok(sidebarContent.includes('id: "security"'), "Sidebar must have security tab");

    // Must NOT have profile or organization as settings tabs
    assert.ok(!sidebarContent.includes('id: "profile"'), "Sidebar must NOT have profile as a settings tab");
    assert.ok(!sidebarContent.includes('id: "organization"'), "Sidebar must NOT have organization as a settings tab");

    // Must have clear navigation links to /profile and /profile/section/organizer
    assert.ok(sidebarContent.includes('to="/profile"'), "Sidebar must have a navigation link to /profile");
    assert.ok(sidebarContent.includes('to="/profile/section/organizer"'), "Sidebar must have a navigation link to /profile/section/organizer");
});

test("Profile vs Settings: UserSettings.jsx defaults to account and removes duplicate forms", () => {
    const settingsPath = path.join(clientSrc, "pages/UserSettings.jsx");
    const settingsContent = fs.readFileSync(settingsPath, "utf-8");

    // Default tab must be account
    assert.ok(
        settingsContent.includes('SECTION_TITLES[section] ? section : "account"') ||
            settingsContent.includes('activeTab = section || "account"'),
        "UserSettings must default activeTab to account"
    );
    assert.ok(!settingsContent.includes("WebsiteSettingsSection"), "UserSettings must not mount WebsiteSettingsSection");

    // Redirection cards for profile and organization
    assert.ok(
        settingsContent.includes('to="/profile"'),
        "UserSettings must redirect/link profile tab to /profile"
    );
    assert.ok(
        settingsContent.includes('to="/profile/section/organizer"'),
        "UserSettings must redirect/link organization tab to /profile/section/organizer"
    );

    // Must not mount duplicate ProfileSection or OrganizationSection
    assert.ok(!settingsContent.includes("<ProfileSection"), "UserSettings must not mount ProfileSection");
    assert.ok(!settingsContent.includes("<OrganizationSection"), "UserSettings must not mount OrganizationSection");
});

test("Profile vs Settings: Profile.jsx distinguishes public view vs self management", () => {
    const profilePath = path.join(clientSrc, "pages/Profile.jsx");
    const profileContent = fs.readFileSync(profilePath, "utf-8");

    // Distinguishes public view
    assert.ok(profileContent.includes("isPublicView"), "Profile.jsx must declare isPublicView");
    assert.ok(profileContent.includes("isOwnPublicProfile"), "Profile.jsx must declare isOwnPublicProfile");

    // Banner on own public profile preview
    assert.ok(
        profileContent.includes("Public Profile Preview") || profileContent.includes("This is how your profile appears to others"),
        "Profile.jsx must render public preview banner when viewing own profile"
    );
    assert.ok(
        profileContent.includes("Edit My Profile"),
        "Profile.jsx must have action to navigate back to /profile"
    );

    // View Public Profile button in editable header
    assert.ok(
        profileContent.includes("View Public Profile"),
        "Profile.jsx must have a prominent 'View Public Profile' button in the header"
    );
});

test("Profile vs Settings: EventDetails.jsx uses buildUserProfileUrl", () => {
    const eventDetailsPath = path.join(clientSrc, "pages/EventDetails.jsx");
    const eventDetailsContent = fs.readFileSync(eventDetailsPath, "utf-8");

    assert.ok(
        eventDetailsContent.includes("buildUserProfileUrl(event.organizer)"),
        "EventDetails.jsx must use buildUserProfileUrl for organizer links"
    );
});
