import fs from "fs";
import path from "path";
import sendEmail from "../utils/sendEmail.js";
import { escapeHtml, sanitizeHttpUrl } from "../utils/sanitizeHtml.js";

/**
 * Formats booking confirmation email subject, plain-text, and HTML receipt.
 */
export function buildBookingConfirmationEmail({ booking, event }) {
    const eventTitle = event?.title || booking?.historicalSnapshot?.title || "Your Event";
    const firstName = booking?.attendee?.first_name || "Attendee";
    const ticketName = booking?.ticket?.name || "Standard";
    const qty = booking?.ticket?.quantity || 1;
    const ticketCode = booking?.ticketCode || String(booking?._id || "");
    const amount = Number(booking?.amountPaid || 0).toFixed(2);
    const currency = booking?.currency || event?.currency || "INR";
    const eventDate = event?.date
        ? new Date(event.date).toLocaleDateString("en-US", {
              year: "numeric",
              month: "short",
              day: "numeric",
          })
        : "Date TBA";
    const mode = booking?.attendanceMode || event?.location?.mode || "physical";
    const venueName =
        event?.location?.physical?.venueSnapshot?.name ||
        (mode === "online" ? "Online Event" : "Venue TBA");
    const rawJoinUrl =
        mode === "online" || mode === "hybrid"
            ? event?.location?.online?.joinUrl || ""
            : "";
    const joinUrl = sanitizeHttpUrl(rawJoinUrl);

    const subject = `Booking Confirmed: ${eventTitle} (Ticket ${ticketCode})`;

    const lines = [
        `Hi ${firstName},`,
        "",
        `Your booking for "${eventTitle}" is confirmed!`,
        `Ticket Code: ${ticketCode}`,
        `Ticket Tier: ${ticketName} x ${qty}`,
        `Amount Paid: ${Number(amount) === 0 ? "Free" : `${currency} ${amount}`}`,
        `Date: ${eventDate}${event?.startTime ? ` at ${event.startTime}` : ""}`,
        `Location: ${venueName}`,
    ];
    if (joinUrl) {
        lines.push(`Join Link: ${joinUrl}`);
    }
    lines.push("", "Your PDF ticket pass is attached and also available anytime in My Bookings.", "", "— Frontrow — Your pass to the rooms where culture happens.");

    const safeFirstName = escapeHtml(firstName);
    const safeEventTitle = escapeHtml(eventTitle);
    const safeTicketCode = escapeHtml(ticketCode);
    const safeTicketName = escapeHtml(ticketName);
    const safeQty = escapeHtml(qty);
    const safeCurrency = escapeHtml(currency);
    const safeAmount = escapeHtml(amount);
    const safeEventDate = escapeHtml(eventDate);
    const safeStartTime = escapeHtml(event?.startTime || "");
    const safeVenueName = escapeHtml(venueName);
    const safeJoinUrl = escapeHtml(joinUrl);

    const html = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#1f2937;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;">
            <h2 style="color:#7c3aed;margin:0 0 12px;">Booking Confirmed!</h2>
            <p>Hi ${safeFirstName},</p>
            <p>Your reservation for <strong>${safeEventTitle}</strong> has been confirmed.</p>
            <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:16px 0;">
                <p style="margin:4px 0;"><strong>Ticket Code:</strong> ${safeTicketCode}</p>
                <p style="margin:4px 0;"><strong>Tickets:</strong> ${safeTicketName} &times; ${safeQty}</p>
                <p style="margin:4px 0;"><strong>Total:</strong> ${Number(amount) === 0 ? "Free" : `${safeCurrency} ${safeAmount}`}</p>
                <p style="margin:4px 0;"><strong>Schedule:</strong> ${safeEventDate}${safeStartTime ? ` &bull; ${safeStartTime}` : ""}</p>
                <p style="margin:4px 0;"><strong>Venue / Access:</strong> ${safeVenueName}</p>
                ${safeJoinUrl ? `<p style="margin:4px 0;"><strong>Join URL:</strong> <a href="${safeJoinUrl}">${safeJoinUrl}</a></p>` : ""}
            </div>
            <p style="font-size:13px;color:#6b7280;">Your ticket pass is attached to this email and accessible anytime inside your Frontrow account.</p>
            <p style="font-size:12px;color:#9ca3af;margin-top:12px;">Frontrow &mdash; Your pass to the rooms where culture happens.</p>
        </div>
    `.trim();

    return { subject, text: lines.join("\n"), html };
}

/**
 * Dispatches confirmation email (with generated PDF pass attached if present on disk).
 */
export async function sendBookingConfirmationEmail({ booking, event, pdfPath, toEmail }) {
    const recipient = toEmail || booking?.attendee?.email;
    if (!recipient) {
        return { skipped: true, reason: "No attendee email provided" };
    }

    const { subject, text, html } = buildBookingConfirmationEmail({ booking, event });

    const attachments = [];
    const targetPdf = pdfPath || booking?.ticketPdf;
    if (targetPdf && fs.existsSync(targetPdf)) {
        attachments.push({
            filename: path.basename(targetPdf),
            path: targetPdf,
        });
    }

    return sendEmail(recipient, subject, text, { html, attachments });
}
