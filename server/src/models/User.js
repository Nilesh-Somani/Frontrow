import mongoose from "mongoose";

/* ---------- ADDRESS SCHEMA ---------- */
const addressSchema = new mongoose.Schema(
    {
        street: { type: String, default: "" },
        city: { type: String, default: "" },
        state: { type: String, default: "" },
        zipCode: { type: String, default: "" },
        country: { type: String, default: "" },
    },
    { _id: false }
);

const savedAddressSchema = new mongoose.Schema(
    {
        label: {
            type: String,
            enum: ["Main", "Home", "Office", "Work", "Billing", "Other"],
            default: "Main",
        },
        customLabel: { type: String, trim: true, maxlength: 40, default: "" },
        street: { type: String, required: true, trim: true, maxlength: 200 },
        city: { type: String, required: true, trim: true, maxlength: 100 },
        state: { type: String, required: true, trim: true, maxlength: 100 },
        zipCode: { type: String, required: true, trim: true, maxlength: 20 },
        country: { type: String, trim: true, maxlength: 100, default: "" },
        isDefault: { type: Boolean, default: false },
    },
    { _id: true, timestamps: true }
);

/* ---------- COMMON PROFILE (ALL ROLES) ---------- */
const avatarHistorySchema = new mongoose.Schema(
    {
        url: { type: String, required: true, trim: true },
        publicId: { type: String, trim: true },
        hash: { type: String, trim: true },
        uploadedAt: { type: Date, default: Date.now },
    },
    { _id: true }
);

const profileSchema = new mongoose.Schema(
    {
        firstName: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
        middleName: { type: String, trim: true, maxlength: 80 },
        lastName: { type: String, required: true, trim: true, maxlength: 80 },
        phone: { type: String, trim: true, maxlength: 30 },
        dateOfBirth: { type: Date, default: null },
        avatar: String,
        avatarHistory: { type: [avatarHistorySchema], default: [] },
        bio: { type: String, maxlength: 1000 },
        website: { type: String, trim: true, maxlength: 255 },
        address: { type: addressSchema, default: () => ({}) },
    },
    { _id: false }
);

/* ---------- ORGANIZER PROFILE ---------- */
const organizerProfileSchema = new mongoose.Schema(
    {
        personalInfo: {
            dateOfBirth: Date,
        },

        businessInfo: {
            businessName: String,
            businessType: String,
            address: String,
            phone: String,
            email: String,
            website: String,
        },

        venueInfo: {
            name: { type: String },
            type: { type: String },
            address: { type: String },
            capacity: { type: Number },
            costPerDay: { type: Number },
            description: { type: String },
            photos: [{ type: String }],
        },

        eventTypes: [String],
        experience: String,

        documents: {
            license: String,
            insurance: String,
            identity: String,
        },

        payoutPreferences: {
            primaryMethod: {
                type: String,
                enum: ["bank", "upi", "razorpay_linked"],
                default: "bank",
            },
            payoutSchedule: {
                type: String,
                enum: ["after_event", "during_event", "per_booking"],
                default: "after_event",
            },
            duringEventAdvancePercent: { type: Number, min: 10, max: 90, default: 50 },
            bank: {
                accountHolder: String,
                accountNumber: String,
                ifsc: String,
                bankName: String,
            },
            upi: {
                vpa: String,
                accountHolder: String,
            },
            razorpayAccountId: String,
        },

        isCompleted: { type: Boolean, default: false },
        incompleteDeadlineAt: {
            type: Date,
            default: () => new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        },

        status: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending",
        },
    },
    { _id: false }
);

const billingSchema = new mongoose.Schema(
    {
        address: String,
        city: String,
        state: String,
        zip: String,
        country: String,
        taxId: String,
        businessName: String,
    },
    { _id: false, strict: false }
);

const sessionSchema = new mongoose.Schema(
    {
        sessionId: { type: String, required: true },
        tokenHash: String,
        ip: { type: String, default: "127.0.0.1" },
        userAgent: { type: String, default: "Unknown Browser" },
        browser: { type: String, default: "Browser" },
        os: { type: String, default: "OS" },
        device: { type: String, default: "Desktop" },
        createdAt: { type: Date, default: Date.now },
        lastActive: { type: Date, default: Date.now },
        expiresAt: { type: Date, default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
        isRevoked: { type: Boolean, default: false },
    },
    { _id: true, timestamps: true }
);

const profileVisibilitySchema = new mongoose.Schema(
    {
        // Basic Information
        avatar: { type: Boolean, default: true },
        displayName: { type: Boolean, default: true },
        bio: { type: Boolean, default: true },

        // Contact Information (Conservative Defaults: false)
        email: { type: Boolean, default: false },
        phone: { type: Boolean, default: false },

        // Personal / Location Information
        location: { type: Boolean, default: true },
        website: { type: Boolean, default: true },
        dateOfBirth: { type: Boolean, default: false },

        // Organizer Information
        businessName: { type: Boolean, default: true },
        businessBio: { type: Boolean, default: true },
        businessWebsite: { type: Boolean, default: true },
        businessLocation: { type: Boolean, default: true },
        businessEmail: { type: Boolean, default: false },
        businessPhone: { type: Boolean, default: false },
        eventTypes: { type: Boolean, default: true },
    },
    { _id: false }
);

/* ---------- PASSKEY CREDENTIAL (WebAuthn) ---------- */
const passkeyCredentialSchema = new mongoose.Schema(
    {
        credentialID: { type: String, required: true },
        credentialPublicKey: { type: String, required: true }, // base64url-encoded
        counter: { type: Number, default: 0 },
        transports: { type: [String], default: [] },
        name: { type: String, default: "Passkey" },
        createdAt: { type: Date, default: Date.now },
        lastUsedAt: { type: Date, default: null },
    },
    { _id: true }
);

/* ---------- USER SCHEMA ---------- */
const userSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            unique: true,
            required: true,
            trim: true,
            lowercase: true,
            match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address"],
        },
        userId: {
            type: String,
            unique: true,
            required: true,
            trim: true,
            lowercase: true,
            minlength: [3, "User ID must be at least 3 characters"],
            maxlength: [40, "User ID cannot exceed 40 characters"],
        },
        password: { type: String, required: true },

        role: {
            type: String,
            enum: ["user", "organizer", "admin", "headAdmin"],
            default: "user",
        },

        oauth: {
            googleId: { type: String, sparse: true, index: true },
            googleEmail: { type: String, default: "" },
            providers: { type: [String], default: [] },
            pendingGoogleOtpHash: { type: String, select: false },
            pendingGoogleOtpExpires: { type: Date, select: false },
        },

        privacy: {
            isProfilePublic: { type: Boolean, default: true },
            showEmail: { type: Boolean, default: false },
            showPhone: { type: Boolean, default: false },
            profileVisibility: {
                type: profileVisibilitySchema,
                default: () => ({}),
            },
        },

        permissions: {
            type: Object,
            default: {},
        },

        profileStatus: {
            type: String,
            enum: ["incomplete", "completed"],
            default: "incomplete",
        },

        profile: {
            type: profileSchema,
            required: true,
        },

        organizerProfile: {
            type: organizerProfileSchema,
            default: () => ({ status: "pending" }),
        },

        organizerApplicationDraft: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
        },

        savedEvents: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
            default: [],
        },

        sessions: {
            type: [sessionSchema],
            default: [],
        },

        settings: {
            billing: { type: billingSchema, default: () => ({}) },
            addresses: { type: [savedAddressSchema], default: [] },
            notifications: {
                type: mongoose.Schema.Types.Mixed,
                default: () => ({
                    overall: true,
                    inApp: {
                        bookingConfirmation: true,
                        eventUpdates: true,
                        reminders: true,
                        marketing: false,
                    },
                    email: {
                        bookingConfirmation: true,
                        eventUpdates: true,
                        reminders: true,
                        marketing: false,
                    },
                    sms: {
                        bookingConfirmation: true,
                        eventUpdates: false,
                        reminders: true,
                        marketing: false,
                    },
                    push: {
                        bookingConfirmation: false,
                        eventUpdates: false,
                        reminders: false,
                        permission: "default",
                    },
                }),
            },
            preferences: {
                language: { type: String, default: "en" },
                currency: { type: String, default: "INR" },
                timezone: { type: String, default: "Asia/Kolkata" },
                theme: { type: String, enum: ["light", "dark", "system"], default: "system" },
                dateFormat: {
                    type: String,
                    enum: [
                        "DD/MM/YYYY",
                        "MM/DD/YYYY",
                        "YYYY-MM-DD",
                        "DD-MM-YYYY",
                        "MMM D, YYYY",
                        "D MMM YYYY",
                        "MMMM D, YYYY",
                    ],
                    default: "MMM D, YYYY",
                },
                numberFormat: {
                    type: String,
                    enum: ["1,000.00", "1,00,000.00", "1.000,00", "1 000,00"],
                    default: "1,000.00",
                },
            },
        },

        security: {
            twoFactorEnabled: { type: Boolean, default: false },
            twoFactorSecret: { type: String, select: false },
            temp2FASecret: { type: String, select: false },
            passwordHistory: { type: [String], select: false, default: [] },
            accountDeleted: { type: Boolean, default: false },
            deletedAt: Date,
            suspensionReason: { type: String, default: "", trim: true, maxlength: 500 },
            suspendedAt: { type: Date, default: null },
            suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
            suspensionAppeal: {
                status: {
                    type: String,
                    enum: ["none", "pending", "approved", "rejected"],
                    default: "none",
                },
                message: { type: String, default: "", trim: true, maxlength: 1000 },
                submittedAt: { type: Date, default: null },
                reviewedAt: { type: Date, default: null },
                reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
                adminNote: { type: String, default: "", trim: true, maxlength: 500 },
            },
            currentChallenge: { type: String, select: false },
            passkeys: { type: [passkeyCredentialSchema], default: [] },
        },
    },
    { timestamps: true }
);

/* ---------- CLEANUP, SINGLE-HEAD-ADMIN & PRIVACY SYNCHRONIZATION ---------- */
userSchema.pre("save", async function (next) {
    // Enforce single headAdmin invariant across the entire platform
    if (this.role === "headAdmin" && (this.isNew || this.isModified("role"))) {
        const existingHeadAdmin = await this.constructor
            .findOne({ role: "headAdmin", _id: { $ne: this._id } })
            .select("_id");
        if (existingHeadAdmin) {
            return next(new Error("Only one headAdmin account is allowed on the platform"));
        }
    }

    if (this.role !== "organizer") {
        this.organizerProfile = undefined;
    } else {
        if (!this.organizerProfile) {
            this.organizerProfile = {};
        }
        if (!this.organizerProfile.incompleteDeadlineAt) {
            this.organizerProfile.incompleteDeadlineAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
        }
    }

    if (this.role === "headAdmin" || this.role === "user") {
        // headAdmin has implicit full permissions; user role uses shared RolePermission
        if (this.permissions && Object.keys(this.permissions).length > 0) {
            this.permissions = {};
        }
    }

    if (this.privacy) {
        if (!this.privacy.profileVisibility) {
            this.privacy.profileVisibility = {};
        }

        if (this.isNew) {
            if (this.privacy.profileVisibility?.email !== undefined) {
                this.privacy.showEmail = Boolean(this.privacy.profileVisibility.email);
            } else if (this.privacy.showEmail !== undefined) {
                this.privacy.profileVisibility.email = Boolean(this.privacy.showEmail);
            }

            if (this.privacy.profileVisibility?.phone !== undefined) {
                this.privacy.showPhone = Boolean(this.privacy.profileVisibility.phone);
            } else if (this.privacy.showPhone !== undefined) {
                this.privacy.profileVisibility.phone = Boolean(this.privacy.showPhone);
            }
        } else {
            if (this.isModified("privacy.profileVisibility.email")) {
                this.privacy.showEmail = Boolean(this.privacy.profileVisibility.email);
            } else if (this.isModified("privacy.showEmail")) {
                this.privacy.profileVisibility.email = Boolean(this.privacy.showEmail);
            }

            if (this.isModified("privacy.profileVisibility.phone")) {
                this.privacy.showPhone = Boolean(this.privacy.profileVisibility.phone);
            } else if (this.isModified("privacy.showPhone")) {
                this.privacy.profileVisibility.phone = Boolean(this.privacy.showPhone);
            }
        }
    }

    if (this.isModified("userId") && typeof this.userId === "string") {
        this.userId = this.userId.trim().toLowerCase();
    }
    if (this.isModified("email") && typeof this.email === "string") {
        this.email = this.email.trim().toLowerCase();
    }

    next();
});

userSchema.pre("findOneAndUpdate", async function (next) {
    const update = this.getUpdate() || {};
    const targetRole = update.role || update.$set?.role;
    if (targetRole === "headAdmin") {
        const query = this.getQuery();
        const currentDoc = await this.model.findOne(query).select("_id");
        const existingHeadAdmin = await this.model
            .findOne({
                role: "headAdmin",
                ...(currentDoc ? { _id: { $ne: currentDoc._id } } : {}),
            })
            .select("_id");
        if (existingHeadAdmin) {
            return next(new Error("Only one headAdmin account is allowed on the platform"));
        }
    }
    next();
});

// Database-level unique partial index: strictly guarantees at most ONE headAdmin account
userSchema.index(
    { role: 1 },
    {
        unique: true,
        partialFilterExpression: { role: "headAdmin" },
        name: "unique_singleton_headAdmin",
    }
);

export default mongoose.model("User", userSchema);