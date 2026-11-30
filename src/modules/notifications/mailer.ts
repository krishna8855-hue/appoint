import nodemailer from "nodemailer";
import { getEnv, isSmtpConfigured } from "@/config/env";
import { logger } from "@/shared/logger/logger";

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface SendMailResult {
  channel: "EMAIL" | "DEV_LOG";
  messageId: string;
}

export async function sendNotificationEmail(input: SendMailInput): Promise<SendMailResult> {
  if (!isSmtpConfigured()) {
    logger.info("Development notification logger (SMTP not configured)", {
      to: input.to,
      subject: input.subject,
      preview: input.text,
    });
    return {
      channel: "DEV_LOG",
      messageId: `dev-log-${Date.now()}`,
    };
  }

  const env = getEnv();
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASSWORD,
    },
  });

  const info = await transporter.sendMail({
    from: env.SMTP_FROM,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });

  return {
    channel: "EMAIL",
    messageId: info.messageId,
  };
}
