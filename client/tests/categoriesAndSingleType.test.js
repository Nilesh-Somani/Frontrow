import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
    formatCategoryName,
    toCategorySlug,
    splitCompoundCategoryInput,
    validateSingleTypeCategoryName,
} from "../src/utils/categoryValidation.js";
import {
    CATEGORY_SEARCH_THRESHOLD,
    isPublicGlobalCategory,
    filterPublicCategories,
    computeCategoryBestScore,
    selectBestCategories,
    getHomeCategoryColumnCount,
    filterCategoriesByQuery,
} from "../src/utils/categoryUtils.js";
import {
    CURATED_SINGLE_TYPE_CATEGORIES,
    validateSingleTypeCategoryName as validateServerSingleType,
} from "../../server/src/utils/categoryValidation.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Single-Type Category Validation: rejects compound categories and splits cleanly", () => {
    for (const compound of [
        "Art & Science",
        "Sports & Fitness",
        "Food and Drink",
        "Music / Dance",
        "Health + Wellness",
        "Design, Photography",
    ]) {
        const res = validateSingleTypeCategoryName(compound);
        assert.equal(res.isValid, false, `Expected '${compound}' to be rejected as compound`);
        assert.ok(res.suggestedParts.length >= 2, `Expected split suggestions for '${compound}'`);

        const serverRes = validateServerSingleType(compound);
        assert.equal(serverRes.isValid, false, `Expected server validator to reject '${compound}'`);
    }

    assert.deepEqual(splitCompoundCategoryInput("Art & Science"), ["Art", "Science"]);
    assert.deepEqual(splitCompoundCategoryInput("Food and Drink"), ["Food", "Drink"]);

    const artValid = validateSingleTypeCategoryName("  art  ");
    assert.equal(artValid.isValid, true);
    assert.equal(artValid.normalized, "Art");
    assert.equal(artValid.slug, "art");

    const aiValid = validateSingleTypeCategoryName("ai robotics");
    assert.equal(aiValid.isValid, true);
    assert.equal(aiValid.normalized, "AI Robotics");
    assert.equal(formatCategoryName("science"), "Science");
    assert.equal(toCategorySlug("Machine Learning"), "machine-learning");
});

test("Curated Single-Type Seed Categories: includes rich test dataset and zero compound names", () => {
    assert.ok(
        CURATED_SINGLE_TYPE_CATEGORIES.length >= 25,
        `Expected >= 25 curated single-type categories, found ${CURATED_SINGLE_TYPE_CATEGORIES.length}`
    );

    const names = CURATED_SINGLE_TYPE_CATEGORIES.map((c) => c.name);
    assert.ok(names.includes("Art") && names.includes("Science"), "Art and Science must be separate categories");
    assert.ok(names.includes("Food") && names.includes("Drink"), "Food and Drink must be separate categories");
    assert.ok(names.includes("Health") && names.includes("Wellness"), "Health and Wellness must be separate categories");

    for (const cat of CURATED_SINGLE_TYPE_CATEGORIES) {
        const check = validateServerSingleType(cat.name);
        assert.equal(check.isValid, true, `Seed category '${cat.name}' must be single-type valid`);
    }
});

test("Home Page Categories: responsive single-row counts match screen size", () => {
    assert.equal(getHomeCategoryColumnCount(360), 2);
    assert.equal(getHomeCategoryColumnCount(639), 2);
    assert.equal(getHomeCategoryColumnCount(640), 3);
    assert.equal(getHomeCategoryColumnCount(767), 3);
    assert.equal(getHomeCategoryColumnCount(768), 4);
    assert.equal(getHomeCategoryColumnCount(1023), 4);
    assert.equal(getHomeCategoryColumnCount(1024), 6);
    assert.equal(getHomeCategoryColumnCount(1440), 6);
});

test("Best-Criteria Ranking & Public Filtering: selects top global categories only", () => {
    const sampleCategories = [
        {
            _id: "1",
            name: "PrivateOrganizerCat",
            scope: "organizer",
            approvalStatus: "pending",
            upcomingEventsCount: 99,
            bookingsCount: 999,
        },
        {
            _id: "2",
            name: "PrivateEventCat",
            scope: "event",
            approvalStatus: "rejected",
            upcomingEventsCount: 50,
        },
        {
            _id: "3",
            name: "Science",
            scope: "global",
            approvalStatus: "approved",
            upcomingEventsCount: 1,
            eventCount: 2,
            bookingsCount: 10,
            viewCount: 50,
            priority: 95,
        },
        {
            _id: "4",
            name: "Music",
            scope: "global",
            approvalStatus: "approved",
            upcomingEventsCount: 5,
            eventCount: 8,
            bookingsCount: 120,
            viewCount: 300,
            priority: 100,
        },
        {
            _id: "5",
            name: "Robotics",
            scope: "global",
            approvalStatus: "approved",
            upcomingEventsCount: 3,
            eventCount: 4,
            bookingsCount: 40,
            viewCount: 120,
            priority: 48,
        },
    ];

    assert.equal(isPublicGlobalCategory(sampleCategories[0]), false);
    assert.equal(isPublicGlobalCategory(sampleCategories[1]), false);
    assert.equal(isPublicGlobalCategory(sampleCategories[3]), true);

    const publicOnly = filterPublicCategories(sampleCategories);
    assert.equal(publicOnly.length, 3);

    const topTwo = selectBestCategories(sampleCategories, 2);
    assert.deepEqual(
        topTwo.map((c) => c.name),
        ["Music", "Robotics"]
    );
    assert.ok(computeCategoryBestScore(topTwo[0]) > computeCategoryBestScore(topTwo[1]));
});

test("Categories Page Search & UI Architecture: search threshold, icons, and zero compound presets", () => {
    const sample = [
        { name: "Science", slug: "science", description: "Physics & chemistry labs", tags: ["stem"] },
        { name: "Robotics", slug: "robotics", description: "Autonomous bots", tags: ["hardware", "ai"] },
        { name: "Music", slug: "music", description: "Live concerts", tags: ["acoustic"] },
    ];
    assert.equal(filterCategoriesByQuery(sample, "hardware").length, 1);
    assert.equal(filterCategoriesByQuery(sample, "sci")[0].name, "Science");
    assert.equal(CATEGORY_SEARCH_THRESHOLD, 8);

    const srcRoot = path.resolve(__dirname, "../src");
    const categoriesPage = fs.readFileSync(path.join(srcRoot, "pages/Categories.jsx"), "utf-8");
    const homePage = fs.readFileSync(path.join(srcRoot, "pages/Home.jsx"), "utf-8");
    const orgAppPage = fs.readFileSync(path.join(srcRoot, "pages/OrganizerApplication.jsx"), "utf-8");
    const basicInfoTab = fs.readFileSync(path.join(srcRoot, "components/events/BasicInfoTab.jsx"), "utf-8");
    const iconFile = fs.readFileSync(path.join(srcRoot, "components/Icon.jsx"), "utf-8");
    const categoryIconsFile = fs.readFileSync(path.join(srcRoot, "utils/categoryIcons.js"), "utf-8");

    assert.ok(categoriesPage.includes("CATEGORY_SEARCH_THRESHOLD") && categoriesPage.includes("SearchInput"));
    assert.ok(homePage.includes("getHomeCategoryColumnCount") && homePage.includes("selectBestCategories"));
    assert.ok(homePage.includes('to="/categories"'));

    // Ensure compound labels were eliminated from OrganizerApplication
    for (const forbidden of ["Music & Concerts", "Sports & Fitness", "Arts & Culture", "Food & Drink", "Health & Wellness"]) {
        assert.ok(!orgAppPage.includes(forbidden), `OrganizerApplication.jsx should not contain compound label '${forbidden}'`);
    }
    assert.ok(orgAppPage.includes("CategorySelector"));
    assert.ok(basicInfoTab.includes("CategorySelector") && basicInfoTab.includes("allowEventScope={true}"));

    // Ensure previously broken icons now return JSX properly and new icons exist
    assert.ok(!iconFile.includes("export const CommunityIcon = ({ size = 18, className = \"\" }) => {"));
    assert.ok(iconFile.includes("ScienceIcon") && iconFile.includes("RoboticsIcon") && iconFile.includes("AstronomyIcon"));
    assert.ok(categoryIconsFile.includes("science:") && categoryIconsFile.includes("robotics:"));
});
