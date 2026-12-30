import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import puppeteer from "puppeteer";
import QRCode from "qrcode";
import {
    buildTicketQrPayload,
    encryptTicketPayload,
    generateTicketCode,
} from "./ticketCrypto.js";
import { escapeCssUrl, escapeHtml } from "./sanitizeHtml.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveTicketTheme(booking, event) {
    const ticketName = String(booking?.ticket?.name || "").toLowerCase();
    const mode = booking?.attendanceMode || event?.location?.mode || "physical";

    if (ticketName.includes("vip") || ticketName.includes("platinum") || ticketName.includes("gold")) {
        return {
            themeGradient: "linear-gradient(120deg, #311042 0%, #7c3aed 55%, #db2777 100%)",
            themeAccent: "#7c3aed",
            tierBg: "rgba(251, 191, 36, 0.25)",
            tierText: "#fef3c7",
            tierBorder: "rgba(251, 191, 36, 0.65)",
        };
    }

    if (mode === "online") {
        return {
            themeGradient: "linear-gradient(120deg, #1e1b4b 0%, #4f46e5 55%, #0ea5e9 100%)",
            themeAccent: "#4f46e5",
            tierBg: "rgba(255, 255, 255, 0.22)",
            tierText: "#ffffff",
            tierBorder: "rgba(255, 255, 255, 0.4)",
        };
    }

    return {
        themeGradient: "linear-gradient(120deg, #4c1d95 0%, #7c3aed 52%, #ec4899 100%)",
        themeAccent: "#7c3aed",
        tierBg: "rgba(255, 255, 255, 0.22)",
        tierText: "#ffffff",
        tierBorder: "rgba(255, 255, 255, 0.4)",
    };
}

function formatTicketDate(dateVal, timeZone = "Asia/Kolkata") {
    if (!dateVal) return "Date TBA";
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return "Date TBA";
    try {
        return new Intl.DateTimeFormat("en-GB", {
            timeZone,
            day: "2-digit",
            month: "short",
            year: "numeric",
        }).format(d);
    } catch {
        return d.toDateString();
    }
}

export const generateTicketPdf = async (booking, event) => {
    try {
        // Ensure encrypted QR token & image exist even for legacy bookings
        if (!booking.ticketCode) {
            booking.ticketCode = generateTicketCode(booking._id);
        }
        if (!booking.qrToken) {
            const payload = buildTicketQrPayload(booking, event);
            booking.qrToken = encryptTicketPayload(payload);
        }
        if (!booking.qrCode || !String(booking.qrCode).startsWith("data:image/")) {
            booking.qrCode = await QRCode.toDataURL(booking.qrToken, {
                errorCorrectionLevel: "M",
                margin: 1,
                width: 320,
                color: { dark: "#1e1b4b", light: "#ffffff" },
            });
        }

        const templatePath = path.resolve(__dirname, "../templates/ticket.html");
        let html = "";
        if (fs.existsSync(templatePath)) {
            html = fs.readFileSync(templatePath, "utf-8");
        } else {
            html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ticket {{ticketCode}}</title></head><body><h1>{{eventTitle}}</h1><p>{{name}} • {{ticket}} × {{qty}}</p><img src="{{qrCode}}" width="180" /></body></html>`;
        }

        const attendeeName =
            `${booking.attendee?.first_name || ""} ${booking.attendee?.last_name || ""}`.trim() ||
            "Attendee";

        const mode = booking.attendanceMode || event?.location?.mode || "physical";
        const tz = event?.timezone || booking?.historicalSnapshot?.timezone || "Asia/Kolkata";
        const venueSnapshot = event?.location?.physical?.venueSnapshot;
        const isOnlineOnly = mode === "online";

        const venueName = isOnlineOnly
            ? event?.location?.online?.platform || "Online Event"
            : venueSnapshot?.name || booking?.historicalSnapshot?.locationName || "Venue TBA";

        const venueAddress = isOnlineOnly
            ? "Access via Frontrow Booking Confirmation"
            : [venueSnapshot?.address, venueSnapshot?.city, venueSnapshot?.state]
                  .filter(Boolean)
                  .join(", ") || "Gate details at entry";

        const organizerName =
            event?.organizerSnapshot?.name ||
            (event?.organizer?.profile
                ? `${event.organizer.profile.firstName || ""} ${event.organizer.profile.lastName || ""}`.trim()
                : "") ||
            "Frontrow Organizer";

        const categoryLabel =
            Array.isArray(event?.categories) && event.categories.length > 0 && event.categories[0]?.name
                ? event.categories[0].name
                : "Live Experience";

        const coverUrl =
            event?.images?.cover?.url ||
            event?.images?.card?.url ||
            booking?.historicalSnapshot?.coverImage ||
            "";
        const safeCssCoverUrl = escapeCssUrl(coverUrl);
        const coverBgStyle = safeCssCoverUrl ? `url('${safeCssCoverUrl}')` : "none";
        const safeQrSrc = String(booking.qrCode || "").startsWith("data:image/")
            ? escapeHtml(booking.qrCode)
            : "";

        const currencyCode = booking.currency || event?.currency || "INR";
        const amountNum = Number(booking.amountPaid || 0);
        const paidDisplay = amountNum > 0 ? `${currencyCode} ${amountNum.toFixed(2)}` : "FREE";

        const theme = resolveTicketTheme(booking, event);

        const replacements = {
            "{{eventTitle}}": escapeHtml(event?.title || booking?.historicalSnapshot?.title || "Event"),
            "{{eventDate}}": escapeHtml(formatTicketDate(event?.date || booking?.historicalSnapshot?.date, tz)),
            "{{eventTime}}": escapeHtml(event?.startTime || booking?.historicalSnapshot?.startTime || "10:00 AM"),
            "{{eventTimezone}}": escapeHtml(tz),
            "{{venueHeading}}": isOnlineOnly ? "Platform" : "Venue",
            "{{venue}}": escapeHtml(venueName),
            "{{venueAddress}}": escapeHtml(venueAddress),
            "{{organizerName}}": escapeHtml(organizerName),
            "{{categoryLabel}}": escapeHtml(categoryLabel),
            "{{name}}": escapeHtml(attendeeName),
            "{{email}}": escapeHtml(booking.attendee?.email || ""),
            "{{ticket}}": escapeHtml(booking.ticket?.name || "Standard"),
            "{{qty}}": escapeHtml(booking.ticket?.quantity || 1),
            "{{amount}}": escapeHtml(amountNum.toFixed(2)),
            "{{currency}}": escapeHtml(currencyCode),
            "{{paidDisplay}}": escapeHtml(paidDisplay),
            "{{paymentStatusText}}": amountNum > 0 ? "Verified Payment" : "Free Registration",
            "{{bookingId}}": escapeHtml(String(booking._id)),
            "{{ticketCode}}": escapeHtml(booking.ticketCode),
            "{{issuedDate}}": escapeHtml(formatTicketDate(booking.createdAt || new Date(), tz)),
            "{{modeLabel}}": escapeHtml(
                mode === "online" ? "Virtual Pass" : mode === "hybrid" ? "Hybrid Pass" : "Physical Pass"
            ),
            "{{modeBadgeText}}":
                mode === "online" ? "Online Access" : mode === "hybrid" ? "Venue + Stream" : "Gate Check-In",
            "{{statusLabel}}": escapeHtml((booking.status || "confirmed").toUpperCase()),
            "{{qrCode}}": safeQrSrc,
            "{{coverBgStyle}}": coverBgStyle,
            "{{themeGradient}}": theme.themeGradient,
            "{{themeAccent}}": theme.themeAccent,
            "{{tierBg}}": theme.tierBg,
            "{{tierText}}": theme.tierText,
            "{{tierBorder}}": theme.tierBorder,
        };

        let populatedHtml = html;
        for (const [token, val] of Object.entries(replacements)) {
            populatedHtml = populatedHtml.split(token).join(val);
        }

        const outputDir = path.resolve(__dirname, "../../uploads/tickets");
        fs.mkdirSync(outputDir, { recursive: true });

        const filePath = path.join(outputDir, `ticket-${booking._id}.pdf`);

        const executablePath = String(process.env.PUPPETEER_EXECUTABLE_PATH || "").trim() || undefined;
        const browser = await puppeteer.launch({
            headless: "new",
            ...(executablePath ? { executablePath } : {}),
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu",
            ],
        });

        try {
            const page = await browser.newPage();
            await page.setContent(populatedHtml, { waitUntil: "domcontentloaded", timeout: 10000 });

            await page.pdf({
                path: filePath,
                format: "A4",
                landscape: true,
                printBackground: true,
            });
        } finally {
            await browser.close();
        }

        return filePath;
    } catch (error) {
        console.error("PDF generation warning:", error.message);
        const outputDir = path.resolve(__dirname, "../../uploads/tickets");
        fs.mkdirSync(outputDir, { recursive: true });
        const fallbackPath = path.join(outputDir, `ticket-${booking._id}.html`);
        fs.writeFileSync(
            fallbackPath,
            `<!DOCTYPE html><html><body style="font-family:sans-serif;padding:24px;"><h1>Ticket: ${escapeHtml(event?.title || "Event")}</h1><p>Ticket Code: ${escapeHtml(booking.ticketCode || booking._id)}</p><p>Attendee: ${escapeHtml(booking.attendee?.first_name || "")} ${escapeHtml(booking.attendee?.last_name || "")}</p>${booking.qrCode ? `<img src="${booking.qrCode}" width="180" />` : ""}</body></html>`
        );
        return fallbackPath;
    }
};
