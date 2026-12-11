import Category from "../models/Category.js";
import Event from "../models/Event.js";
import User from "../models/User.js";
import {
    CURATED_SINGLE_TYPE_CATEGORIES,
    validateSingleTypeCategoryName,
    splitCompoundCategoryInput,
    toCategorySlug,
} from "../utils/categoryValidation.js";

/**
 * Idempotent initialization and normalization of single-type categories.
 * 1. Splits any legacy compound categories (e.g. "Art & Science", "Food & Drink") into separate single-type categories.
 * 2. Seeds the comprehensive 30 single-type categories for testing and discovery.
 */
export const initCategories = async () => {
    try {
        const headAdmin = await User.findOne({ role: { $in: ["headAdmin", "admin"] } }).select("_id");
        const creatorId = headAdmin?._id || null;

        // 1. Reconcile any legacy compound categories in the database
        const existingCategories = await Category.find({});
        for (const cat of existingCategories) {
            const check = validateSingleTypeCategoryName(cat.name);
            if (!check.isValid) {
                const splitParts = splitCompoundCategoryInput(cat.name);
                const replacementIds = [];

                for (const partName of splitParts) {
                    const partCheck = validateSingleTypeCategoryName(partName);
                    if (!partCheck.isValid) continue;

                    let singleCat = await Category.findOne({
                        slug: partCheck.slug,
                        scope: "global",
                    });

                    if (!singleCat) {
                        singleCat = await Category.create({
                            name: partCheck.normalized,
                            slug: partCheck.slug,
                            description: `${partCheck.normalized} events and experiences`,
                            tags: cat.tags || [],
                            scope: "global",
                            approvalStatus: "approved",
                            isActive: true,
                            createdBy: cat.createdBy || creatorId,
                        });
                    }
                    replacementIds.push(singleCat._id);
                }

                if (replacementIds.length > 0) {
                    await Event.updateMany(
                        { categories: cat._id },
                        {
                            $addToSet: { categories: { $each: replacementIds } },
                        }
                    );
                    await Event.updateMany(
                        { categories: cat._id },
                        {
                            $pull: { categories: cat._id },
                        }
                    );
                }

                await Category.deleteOne({ _id: cat._id });
            } else if (!cat.scope || !cat.approvalStatus) {
                await Category.updateOne(
                    { _id: cat._id },
                    {
                        $set: {
                            scope: cat.scope || "global",
                            approvalStatus: cat.approvalStatus || "approved",
                        },
                    }
                );
            }
        }

        // 2. Seed all curated single-type categories idempotently
        let seededCount = 0;
        for (const seed of CURATED_SINGLE_TYPE_CATEGORIES) {
            const slug = seed.slug || toCategorySlug(seed.name);
            const exists = await Category.findOne({
                $or: [
                    { slug, scope: "global" },
                    { name: new RegExp(`^${seed.name}$`, "i"), scope: "global" },
                ],
            });

            if (!exists) {
                await Category.create({
                    name: seed.name,
                    slug,
                    description: seed.description,
                    tags: seed.tags || [],
                    priority: seed.priority || 50,
                    scope: "global",
                    approvalStatus: "approved",
                    isActive: true,
                    createdBy: creatorId,
                });
                seededCount++;
            } else if (!exists.description || !exists.priority) {
                await Category.updateOne(
                    { _id: exists._id },
                    {
                        $set: {
                            description: exists.description || seed.description,
                            priority: exists.priority || seed.priority || 50,
                            tags: exists.tags?.length ? exists.tags : seed.tags || [],
                            scope: exists.scope || "global",
                            approvalStatus: exists.approvalStatus || "approved",
                        },
                    }
                );
            }
        }

        if (seededCount > 0) {
            console.log(`[Categories] Seeded ${seededCount} single-type categories.`);
        }
    } catch (error) {
        console.error("[Categories] Failed to initialize categories:", error.message);
    }
};

export default initCategories;
