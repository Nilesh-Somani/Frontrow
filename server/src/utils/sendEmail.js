import fs from "fs";
import path from "path";
import axios from "axios";
import nodemailer from "nodemailer";

const HTTP_TIMEOUT_MS = 10000;
const SUPPORTED_PROVIDERS = new Set(["sendgrid", "brevo", "resend", "smtp"]);

const MIME_TYPES = {
    ".pdf": "application/pdf",
    ".html": "text/html",
    ".htm": "text/html",
    ".txt": "text/plain",
    ".csv": "text/csv",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
};

const isConfiguredValue = (value) => {
    const trimmed = typeof value === "string" ? value.trim() : "";
    return Boolean(trimmed) && !trimmed.toLowerCase().includes("your_");
};

const warnIfNotTest = (...args) => {
    if (process.env.NODE_ENV !== "test") {
        console.warn(...args);
    }
};

const resolveRecipients = (to) => {
    if (Array.isArray(to)) {
        return to.map((entry) => String(entry || "").trim()).filter(Boolean);
    }
    return String(to || "")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
};

const resolveFromAddress = () => {
    const candidates = [
        process.env.EMAIL_FROM,
        process.env.SMTP_FROM,
        process.env.SMTP_USER,
        process.env.EMAIL_USER,
    ];
    const match = candidates.find((val) => isConfiguredValue(val));
    return match ? match.trim() : "";
};

/**
 * Parses a sender address like `Frontrow <hello@frontrow.events>` or `hello@frontrow.events`
 * into `{ name?, email }` for HTTP email APIs.
 */
export const parseSenderAddress = (rawAddress) => {
    const trimmed = typeof rawAddress === "string" ? rawAddress.trim() : "";
    if (!trimmed) {
        return { email: "" };
    }
    const match = trimmed.match(/^(.*?)\s*<([^<>]+)>$/);
    if (match) {
        const name = match[1].trim().replace(/^["']|["']$/g, "");
        const email = match[2].trim();
        return name ? { name, email } : { email };
    }
    return { email: trimmed };
};

/**
 * Converts Nodemailer-style attachments (`{ filename, path }` or `{ filename, content }`)
 * into `{ filename, content, type }` objects with base64-encoded content.
 */
export const resolveAttachmentsBase64 = (attachments = []) => {
    if (!Array.isArray(attachments) || attachments.length === 0) {
        return [];
    }

    const resolved = [];
    for (const item of attachments) {
        if (!item || typeof item !== "object") continue;

        let base64Content = "";
        if (item.content !== undefined && item.content !== null) {
            if (Buffer.isBuffer(item.content)) {
                base64Content = item.content.toString("base64");
            } else if (ArrayBuffer.isView(item.content)) {
                base64Content = Buffer.from(
                    item.content.buffer,
                    item.content.byteOffset,
                    item.content.byteLength
                ).toString("base64");
            } else if (typeof item.content === "string") {
                base64Content =
                    item.encoding === "base64"
                        ? item.content
                        : Buffer.from(item.content, item.encoding || "utf8").toString("base64");
            } else {
                base64Content = Buffer.from(String(item.content), "utf8").toString("base64");
            }
        } else if (item.path && fs.existsSync(item.path)) {
            base64Content = fs.readFileSync(item.path).toString("base64");
        } else {
            continue;
        }

        const filename = item.filename || (item.path ? path.basename(item.path) : "attachment");
        const ext = path.extname(filename).toLowerCase();
        const type = item.contentType || item.type || MIME_TYPES[ext] || "application/octet-stream";

        resolved.push({ filename, content: base64Content, type });
    }

    return resolved;
};

const HTTP_PROVIDERS = {
    sendgrid: {
        envKey: "SENDGRID_API_KEY",
        url: "https://api.sendgrid.com/v3/mail/send",
        getHeaders: (apiKey) => ({
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        }),
        buildPayload: ({ sender, toList, subject, text, html, attachments }) => {
            const content = [];
            if (text) content.push({ type: "text/plain", value: text });
            if (html) content.push({ type: "text/html", value: html });
            if (content.length === 0) content.push({ type: "text/plain", value: "" });

            return {
                personalizations: [{ to: toList.map((email) => ({ email })) }],
                from: sender,
                subject,
                content,
                ...(attachments.length > 0
                    ? {
                          attachments: attachments.map((att) => ({
                              content: att.content,
                              filename: att.filename,
                              type: att.type,
                              disposition: "attachment",
                          })),
                      }
                    : {}),
            };
        },
        extractMessageId: (response) =>
            response?.headers?.["x-message-id"] ||
            response?.headers?.["X-Message-Id"] ||
            response?.data?.messageId ||
            "sendgrid-accepted",
    },
    brevo: {
        envKey: "BREVO_API_KEY",
        url: "https://api.brevo.com/v3/smtp/email",
        getHeaders: (apiKey) => ({
            "api-key": apiKey,
            "Content-Type": "application/json",
        }),
        buildPayload: ({ sender, toList, subject, text, html, attachments }) => ({
            sender,
            to: toList.map((email) => ({ email })),
            subject,
            ...(text ? { textContent: text } : {}),
            ...(html ? { htmlContent: html } : {}),
            ...(attachments.length > 0
                ? {
                      attachment: attachments.map((att) => ({
                          content: att.content,
                          name: att.filename,
                      })),
                  }
                : {}),
        }),
        extractMessageId: (response) => response?.data?.messageId || "brevo-accepted",
    },
    resend: {
        envKey: "RESEND_API_KEY",
        url: "https://api.resend.com/emails",
        getHeaders: (apiKey) => ({
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        }),
        buildPayload: ({ fromAddress, toList, subject, text, html, attachments }) => ({
            from: fromAddress,
            to: toList,
            subject,
            ...(text ? { text } : {}),
            ...(html ? { html } : {}),
            ...(attachments.length > 0
                ? {
                      attachments: attachments.map((att) => ({
                          content: att.content,
                          filename: att.filename,
                      })),
                  }
                : {}),
        }),
        extractMessageId: (response) =>
            response?.data?.id || response?.data?.messageId || "resend-accepted",
    },
};

const selectProvider = (requestedProvider) => {
    if (requestedProvider) {
        return requestedProvider;
    }
    if (isConfiguredValue(process.env.SENDGRID_API_KEY)) return "sendgrid";
    if (isConfiguredValue(process.env.BREVO_API_KEY)) return "brevo";
    if (isConfiguredValue(process.env.RESEND_API_KEY)) return "resend";
    return "smtp";
};

/**
 * Dispatches email via HTTPS (port 443) email APIs (SendGrid, Brevo, Resend)
 * before falling back to Nodemailer SMTP (`SMTP_*` / legacy `EMAIL_*`).
 */
const sendEmail = async (to, subject, text, options = {}) => {
    const requestedProvider = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
    if (requestedProvider && !SUPPORTED_PROVIDERS.has(requestedProvider)) {
        warnIfNotTest(`[Email] Unsupported EMAIL_PROVIDER "${requestedProvider}"; skipped sendEmail to`, to);
        return { skipped: true, reason: `Unsupported EMAIL_PROVIDER: ${requestedProvider}` };
    }

    const provider = selectProvider(requestedProvider);
    const httpProvider = HTTP_PROVIDERS[provider];

    if (httpProvider) {
        const apiKeyRaw = process.env[httpProvider.envKey];
        if (!isConfiguredValue(apiKeyRaw)) {
            warnIfNotTest(`[Email] ${httpProvider.envKey} not configured; skipped sendEmail to`, to);
            return { skipped: true, reason: "Email credentials not configured" };
        }

        const fromAddress = resolveFromAddress();
        const sender = parseSenderAddress(fromAddress);
        if (!fromAddress || !sender.email) {
            warnIfNotTest(
                "[Email] EMAIL_FROM or SMTP_FROM must be set for HTTP email provider; skipped sendEmail to",
                to
            );
            return {
                skipped: true,
                reason: "EMAIL_FROM or SMTP_FROM must be set for HTTP email provider",
            };
        }

        const toList = resolveRecipients(to);
        const attachments = resolveAttachmentsBase64(options.attachments);
        const payload = httpProvider.buildPayload({
            fromAddress,
            sender,
            toList,
            subject,
            text,
            html: options.html,
            attachments,
        });

        const response = await axios.post(httpProvider.url, payload, {
            headers: httpProvider.getHeaders(apiKeyRaw.trim()),
            timeout: HTTP_TIMEOUT_MS,
        });

        return {
            sent: true,
            provider,
            messageId: httpProvider.extractMessageId(response),
        };
    }

    const user = process.env.SMTP_USER || process.env.EMAIL_USER;
    const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;

    if (!isConfiguredValue(user) || !isConfiguredValue(pass)) {
        warnIfNotTest("[Email] SMTP/EMAIL credentials not configured; skipped sendEmail to", to);
        return { skipped: true, reason: "Email credentials not configured" };
    }

    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT || 587);

    const transportConfig = host
        ? {
              host,
              port,
              secure: port === 465,
              auth: { user, pass },
              connectionTimeout: 10000,
              greetingTimeout: 10000,
              socketTimeout: 15000,
          }
        : {
              service: "gmail",
              auth: { user, pass },
              connectionTimeout: 10000,
              greetingTimeout: 10000,
              socketTimeout: 15000,
          };

    const transporter = nodemailer.createTransport(transportConfig);

    const info = await transporter.sendMail({
        from: resolveFromAddress() || user,
        to,
        subject,
        text,
        ...(options.html ? { html: options.html } : {}),
        ...(Array.isArray(options.attachments) && options.attachments.length > 0
            ? { attachments: options.attachments }
            : {}),
    });

    return { sent: true, provider: "smtp", messageId: info?.messageId };
};

export default sendEmail;
