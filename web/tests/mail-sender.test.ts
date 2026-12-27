import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nodemailer from "nodemailer";
import { sendPlainEmail } from "../lib/server-runtime.mjs";

vi.mock("nodemailer", () => ({ default: { createTransport: vi.fn() } }));

const sendMail = vi.fn();
const message = {
  to: "recipient@example.test",
  subject: "Synthetic receipt",
  text: "Synthetic receipt body",
  replyTo: "info@decisionmodels.io",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SMTP_HOST", "smtp.example.test");
  vi.stubEnv("SMTP_USER", "synthetic");
  vi.stubEnv("SMTP_PASS", "synthetic");
  vi.mocked(nodemailer.createTransport).mockReturnValue(
    { sendMail } as unknown as ReturnType<typeof nodemailer.createTransport>,
  );
});

afterEach(() => vi.unstubAllEnvs());

describe("Decision Models Local sender", () => {
  it.each(["local@mail.decisionmodels.io", "Decision Models <local@mail.decisionmodels.io>"])(
    "passes the configured branded From %s and preserves Reply-To",
    async (from) => {
      vi.stubEnv("MAIL_FROM", from);
      await expect(sendPlainEmail(message)).resolves.toBe(true);
      expect(sendMail).toHaveBeenCalledExactlyOnceWith({ ...message, from });
    },
  );

  it.each([
    "Decision Models <local@mail.mintapis.com>",
    "local@mail.decisionmodels.io.example.test",
    "info@decisionmodels.io",
    "attacker@example.test, Decision Models <local@mail.decisionmodels.io>",
    "Decision Models <local@mail.decisionmodels.io>\r\nBcc: other@example.test",
  ])("rejects %s before SMTP submission", async (from) => {
    vi.stubEnv("MAIL_FROM", from);
    await expect(sendPlainEmail(message)).rejects.toThrow("MAIL_FROM must be local@mail.decisionmodels.io");
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("keeps mail queued when SMTP has no configured From", async () => {
    vi.stubEnv("MAIL_FROM", undefined);
    await expect(sendPlainEmail(message)).resolves.toBe(false);
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  it("requires STARTTLS when configured for port 587", async () => {
    vi.stubEnv("MAIL_FROM", "local@mail.decisionmodels.io");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_REQUIRE_TLS", "true");

    await expect(sendPlainEmail(message)).resolves.toBe(true);
    expect(nodemailer.createTransport).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ port: 587, secure: false, requireTLS: true }),
    );
  });
});
