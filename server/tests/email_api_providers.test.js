import fs from "fs";
import os from "os";
import path from "path";
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import nodemailer from "nodemailer";
import sendEmail, {
    parseSenderAddress,
    resolveAttachmentsBase64,
} from "../src/utils/sendEmail.js";

const EMAIL_ENV_KEYS = [
    "EMAIL_PROVIDER",
    "EMAIL_FROM",
    "SMTP_FROM",
    "SMTP_USER",
    "SMTP_PASS",
    "EMAIL_USER",
    "EMAIL_PASS",
    "SENDGRID_API_KEY",
    "BREVO_API_KEY",
    "RESEND_API_KEY",
    "NODE_ENV",
];

async function withCleanEmailEnv(overrides, fn) {
    const snapshot = new Map();
    for (const key of EMAIL_ENV_KEYS) {
        snapshot.set(key, process.env[key]);
        delete process.env[key];
    }
    process.env.NODE_ENV = "test";
    for (const [key, val] of Object.entries(overrides)) {
        if (val === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = val;
        }
    }

    try {
        return await fn();
    } finally {
        for (const key of EMAIL_ENV_KEYS) {
            const prev = snapshot.get(key);
            if (prev === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = prev;
            }
        }
    }
}

test("parseSenderAddress extracts name and email cleanly", () => {
    assert.deepEqual(parseSenderAddress("Frontrow <hello@frontrow.events>"), {
        name: "Frontrow",
        email: "hello@frontrow.events",
    });
    assert.deepEqual(parseSenderAddress('"Frontrow Events" <hello@frontrow.events>'), {
        name: "Frontrow Events",
        email: "hello@frontrow.events",
    });
    assert.deepEqual(parseSenderAddress("hello@frontrow.events"), {
        email: "hello@frontrow.events",
    });
    assert.deepEqual(parseSenderAddress(""), { email: "" });
});

test("resolveAttachmentsBase64 converts file path and buffer/string attachments to base64", () => {
    const tmpFile = path.join(os.tmpdir(), `frontrow-test-ticket-${Date.now()}.pdf`);
    fs.writeFileSync(tmpFile, Buffer.from("%PDF-1.4 mock ticket"));

    try {
        const resolved = resolveAttachmentsBase64([
            { filename: "ticket.pdf", path: tmpFile },
            { filename: "notes.txt", content: "Hello Frontrow" },
        ]);

        assert.equal(resolved.length, 2);
        assert.deepEqual(resolved[0], {
            filename: "ticket.pdf",
            content: Buffer.from("%PDF-1.4 mock ticket").toString("base64"),
            type: "application/pdf",
        });
        assert.deepEqual(resolved[1], {
            filename: "notes.txt",
            content: Buffer.from("Hello Frontrow", "utf8").toString("base64"),
            type: "text/plain",
        });
    } finally {
        if (fs.existsSync(tmpFile)) {
            fs.unlinkSync(tmpFile);
        }
    }
});

test("SendGrid HTTPS API posts exact v3 payload with Bearer auth and base64 file attachment", async () => {
    const tmpFile = path.join(os.tmpdir(), `frontrow-sg-${Date.now()}.pdf`);
    const fileBytes = Buffer.from("SG-PDF-PASS");
    fs.writeFileSync(tmpFile, fileBytes);

    const postMock = mock.method(axios, "post", async () => ({
        status: 202,
        headers: { "x-message-id": "sg-msg-123" },
        data: "",
    }));

    try {
        await withCleanEmailEnv(
            {
                SENDGRID_API_KEY: "SG.test_real_key_123",
                EMAIL_FROM: "Frontrow <hello@frontrow.events>",
            },
            async () => {
                const result = await sendEmail(
                    "attendee@example.com",
                    "Booking Confirmed",
                    "Plain text receipt",
                    {
                        html: "<p>HTML receipt</p>",
                        attachments: [{ filename: "pass.pdf", path: tmpFile }],
                    }
                );

                assert.deepEqual(result, {
                    sent: true,
                    provider: "sendgrid",
                    messageId: "sg-msg-123",
                });
                assert.equal(postMock.mock.callCount(), 1);

                const [url, payload, config] = postMock.mock.calls[0].arguments;
                assert.equal(url, "https://api.sendgrid.com/v3/mail/send");
                assert.deepEqual(config, {
                    headers: {
                        Authorization: "Bearer SG.test_real_key_123",
                        "Content-Type": "application/json",
                    },
                    timeout: 10000,
                });
                assert.deepEqual(payload, {
                    personalizations: [{ to: [{ email: "attendee@example.com" }] }],
                    from: { name: "Frontrow", email: "hello@frontrow.events" },
                    subject: "Booking Confirmed",
                    content: [
                        { type: "text/plain", value: "Plain text receipt" },
                        { type: "text/html", value: "<p>HTML receipt</p>" },
                    ],
                    attachments: [
                        {
                            content: fileBytes.toString("base64"),
                            filename: "pass.pdf",
                            type: "application/pdf",
                            disposition: "attachment",
                        },
                    ],
                });
            }
        );
    } finally {
        postMock.mock.restore();
        if (fs.existsSync(tmpFile)) {
            fs.unlinkSync(tmpFile);
        }
    }
});

test("Brevo HTTPS API posts exact v3 payload with api-key header and attachment", async () => {
    const postMock = mock.method(axios, "post", async () => ({
        status: 201,
        data: { messageId: "<brevo-msg-456@relay>" },
    }));

    try {
        await withCleanEmailEnv(
            {
                BREVO_API_KEY: "xkeysib-real-brevo-key",
                EMAIL_FROM: "Frontrow <hello@frontrow.events>",
            },
            async () => {
                const attachmentBytes = Buffer.from("BREVO-TICKET-DATA");
                const result = await sendEmail(
                    "guest@example.com",
                    "Event Reminder",
                    "Starts in 1 hour",
                    {
                        html: "<b>Starts in 1 hour</b>",
                        attachments: [{ filename: "ticket.html", content: attachmentBytes }],
                    }
                );

                assert.deepEqual(result, {
                    sent: true,
                    provider: "brevo",
                    messageId: "<brevo-msg-456@relay>",
                });
                assert.equal(postMock.mock.callCount(), 1);

                const [url, payload, config] = postMock.mock.calls[0].arguments;
                assert.equal(url, "https://api.brevo.com/v3/smtp/email");
                assert.deepEqual(config, {
                    headers: {
                        "api-key": "xkeysib-real-brevo-key",
                        "Content-Type": "application/json",
                    },
                    timeout: 10000,
                });
                assert.deepEqual(payload, {
                    sender: { name: "Frontrow", email: "hello@frontrow.events" },
                    to: [{ email: "guest@example.com" }],
                    subject: "Event Reminder",
                    textContent: "Starts in 1 hour",
                    htmlContent: "<b>Starts in 1 hour</b>",
                    attachment: [
                        {
                            content: attachmentBytes.toString("base64"),
                            name: "ticket.html",
                        },
                    ],
                });
            }
        );
    } finally {
        postMock.mock.restore();
    }
});

test("Resend HTTPS API posts exact payload with Bearer auth and base64 attachments", async () => {
    const postMock = mock.method(axios, "post", async () => ({
        status: 200,
        data: { id: "re_abc_789" },
    }));

    try {
        await withCleanEmailEnv(
            {
                RESEND_API_KEY: "re_real_resend_key",
                SMTP_FROM: "Frontrow <noreply@frontrow.events>",
            },
            async () => {
                const result = await sendEmail(
                    "vip@example.com",
                    "VIP Pass",
                    "Your VIP pass is attached",
                    {
                        html: "<p>Your VIP pass is attached</p>",
                        attachments: [{ filename: "vip.txt", content: "VIP-CODE-1" }],
                    }
                );

                assert.deepEqual(result, {
                    sent: true,
                    provider: "resend",
                    messageId: "re_abc_789",
                });
                assert.equal(postMock.mock.callCount(), 1);

                const [url, payload, config] = postMock.mock.calls[0].arguments;
                assert.equal(url, "https://api.resend.com/emails");
                assert.deepEqual(config, {
                    headers: {
                        Authorization: "Bearer re_real_resend_key",
                        "Content-Type": "application/json",
                    },
                    timeout: 10000,
                });
                assert.deepEqual(payload, {
                    from: "Frontrow <noreply@frontrow.events>",
                    to: ["vip@example.com"],
                    subject: "VIP Pass",
                    text: "Your VIP pass is attached",
                    html: "<p>Your VIP pass is attached</p>",
                    attachments: [
                        {
                            content: Buffer.from("VIP-CODE-1", "utf8").toString("base64"),
                            filename: "vip.txt",
                        },
                    ],
                });
            }
        );
    } finally {
        postMock.mock.restore();
    }
});

test("EMAIL_PROVIDER override selects requested provider or smtp fallback", async () => {
    const postMock = mock.method(axios, "post", async () => ({
        status: 201,
        data: { messageId: "brevo-override-1" },
    }));
    const origCreateTransport = nodemailer.createTransport;
    let smtpCalled = false;

    nodemailer.createTransport = () => ({
        sendMail: async () => {
            smtpCalled = true;
            return { messageId: "smtp-override-1" };
        },
    });

    try {
        await withCleanEmailEnv(
            {
                EMAIL_PROVIDER: "brevo",
                SENDGRID_API_KEY: "SG.ignored_when_brevo_forced",
                BREVO_API_KEY: "xkeysib-forced-brevo",
                EMAIL_FROM: "hello@frontrow.events",
            },
            async () => {
                const res = await sendEmail("a@example.com", "Override", "Body");
                assert.equal(res.provider, "brevo");
                assert.equal(postMock.mock.callCount(), 1);
                assert.equal(postMock.mock.calls[0].arguments[0], "https://api.brevo.com/v3/smtp/email");
            }
        );

        await withCleanEmailEnv(
            {
                EMAIL_PROVIDER: "smtp",
                SENDGRID_API_KEY: "SG.ignored_when_smtp_forced",
                SMTP_USER: "smtp@frontrow.events",
                SMTP_PASS: "smtp-pass",
            },
            async () => {
                const res = await sendEmail("b@example.com", "SMTP Forced", "Body");
                assert.deepEqual(res, {
                    sent: true,
                    provider: "smtp",
                    messageId: "smtp-override-1",
                });
                assert.equal(smtpCalled, true);
                assert.equal(postMock.mock.callCount(), 1);
            }
        );
    } finally {
        postMock.mock.restore();
        nodemailer.createTransport = origCreateTransport;
    }
});

test("skips cleanly when credentials are missing, placeholder, or HTTP sender is unset", async () => {
    const postMock = mock.method(axios, "post", async () => {
        throw new Error("axios.post should not be called when skipped");
    });

    try {
        await withCleanEmailEnv({}, async () => {
            const res = await sendEmail("user@example.com", "Test", "Body");
            assert.equal(res.skipped, true);
        });

        await withCleanEmailEnv(
            {
                SENDGRID_API_KEY: "your_sendgrid_api_key",
                BREVO_API_KEY: "your_brevo_api_key",
                RESEND_API_KEY: "your_resend_api_key",
                SMTP_USER: "your_email@domain.com",
                SMTP_PASS: "your_app_specific_password",
                EMAIL_FROM: "hello@frontrow.events",
            },
            async () => {
                const res = await sendEmail("user@example.com", "Test", "Body");
                assert.equal(res.skipped, true);
            }
        );

        await withCleanEmailEnv(
            {
                SENDGRID_API_KEY: "SG.valid_key_without_sender",
            },
            async () => {
                const res = await sendEmail("user@example.com", "Test", "Body");
                assert.deepEqual(res, {
                    skipped: true,
                    reason: "EMAIL_FROM or SMTP_FROM must be set for HTTP email provider",
                });
            }
        );

        assert.equal(postMock.mock.callCount(), 0);
    } finally {
        postMock.mock.restore();
    }
});
