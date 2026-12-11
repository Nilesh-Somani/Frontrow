/**
 * buildUserForm
 * Creates a structured form object that mirrors the User.js schema.
 * Preserves nested fields for easy mapping in UI.
 *
 * @param {Object} rawUser - User object from API / Redux store
 * @returns {Object} formData - structured form for UI consumption
 */
export function buildUserForm(rawUser) {
    if (!rawUser) return {};

    const user = rawUser?.data?.user || rawUser?.data || rawUser?.user || rawUser;

    const {
        email,
        userId,
        role,
        profile = {},
        organizerProfile = {},
        settings = {},
        security = {},
    } = user;

    let firstName = profile?.firstName || "";
    let lastName = profile?.lastName || "";
    if (!firstName && user.name) {
        const parts = user.name.split(" ");
        firstName = parts[0] || "";
        lastName = parts.slice(1).join(" ") || "";
    }

    const addr = profile?.address || {};
    const notifs = settings?.notifications || {};

    return {
        // PROFILE TAB
        profile: {
            firstName,
            middleName: profile?.middleName || "",
            lastName,
            phone: profile?.phone || "",
            dateOfBirth: profile?.dateOfBirth ? String(profile.dateOfBirth).split("T")[0] : "",
            avatar: profile?.avatar || "",
            avatarHistory: profile?.avatarHistory || [],
            bio: profile?.bio || "",
            website: profile?.website || "",
            address: {
                street: addr.street || "",
                city: addr.city || "",
                state: addr.state || "",
                zipCode: addr.zipCode || "",
                country: addr.country || "",
            },
        },

        // ORGANIZATION TAB (organizer only)
        organization:
            role === "organizer"
                ? {
                    personalInfo: {
                        dateOfBirth: organizerProfile?.personalInfo?.dateOfBirth || "",
                    },
                    businessInfo: {
                        businessName: organizerProfile?.businessInfo?.businessName || "",
                        businessType: organizerProfile?.businessInfo?.businessType || "",
                        address: organizerProfile?.businessInfo?.address || "",
                        phone: organizerProfile?.businessInfo?.phone || "",
                        email: organizerProfile?.businessInfo?.email || "",
                        website: organizerProfile?.businessInfo?.website || "",
                    },
                    venueInfo: {
                        name: organizerProfile?.venueInfo?.name || "",
                        type: organizerProfile?.venueInfo?.type || "",
                        address: organizerProfile?.venueInfo?.address || "",
                        capacity: organizerProfile?.venueInfo?.capacity || "",
                        costPerDay: organizerProfile?.venueInfo?.costPerDay || "",
                        description: organizerProfile?.venueInfo?.description || "",
                        photos: organizerProfile?.venueInfo?.photos || [],
                    },
                    eventTypes: organizerProfile?.eventTypes || [],
                    experience: organizerProfile?.experience || "",
                    documents: {
                        license: organizerProfile?.documents?.license || "",
                        insurance: organizerProfile?.documents?.insurance || "",
                        identity: organizerProfile?.documents?.identity || "",
                    },
                    status: organizerProfile?.status || "pending", // read-only
                    isCompleted: organizerProfile?.isCompleted || false, // read-only
                }
                : null,

        // ACCOUNT TAB
        account: {
            userId: userId || "",
            email: email || "", // read-only
            role: role || "user", // read-only
            preferences: {
                language: settings?.preferences?.language || "en",
                currency: settings?.preferences?.currency || "INR",
                timezone: settings?.preferences?.timezone || "Asia/Kolkata",
                theme: settings?.preferences?.theme || "system",
                dateFormat: settings?.preferences?.dateFormat || "MMM D, YYYY",
                numberFormat: settings?.preferences?.numberFormat || "1,000.00",
            },
        },

        // NOTIFICATIONS TAB
        notifications: {
            overall: notifs.overall !== false,
            inApp: {
                bookingConfirmation: notifs.inApp?.bookingConfirmation !== false,
                eventUpdates: notifs.inApp?.eventUpdates !== false,
                reminders: notifs.inApp?.reminders !== false,
            },
            email: {
                bookingConfirmation: notifs.email?.bookingConfirmation !== false,
                eventUpdates: notifs.email?.eventUpdates !== false,
                reminders: notifs.email?.reminders !== false,
                marketing: Boolean(notifs.email?.marketing),
            },
            sms: {
                bookingConfirmation: notifs.sms?.bookingConfirmation !== false,
                eventUpdates: Boolean(notifs.sms?.eventUpdates),
                reminders: notifs.sms?.reminders !== false,
            },
            push: {
                bookingConfirmation: Boolean(notifs.push?.bookingConfirmation),
                eventUpdates: Boolean(notifs.push?.eventUpdates),
                reminders: Boolean(notifs.push?.reminders),
                permission: notifs.push?.permission || "default",
            },
        },

        // BILLING TAB
        billing: {
            address: settings?.billing?.address || "",
            city: settings?.billing?.city || "",
            state: settings?.billing?.state || "",
            zip: settings?.billing?.zip || "",
            country: settings?.billing?.country || "",
            businessName: settings?.billing?.businessName || "",
            taxId: settings?.billing?.taxId || "",
            addresses: settings?.addresses || [],
        },

        // SECURITY TAB
        security: {
            twoFactorEnabled: Boolean(security?.twoFactorEnabled),
            accountDeleted: Boolean(security?.accountDeleted),
        },
    };
}