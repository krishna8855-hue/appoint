import { NotificationStatus } from "@/generated/prisma/client";
import { appointmentEventSchema, type AppointmentEvent } from "@/events/contracts";
import { isSmtpConfigured } from "@/config/env";
import { logger } from "@/shared/logger/logger";
import { formatDisplayDateTime } from "@/shared/utils/timezone";
import { sendNotificationEmail } from "./mailer";
import { notificationsRepository } from "./notifications.repository";

function buildEmailContent(
  event: AppointmentEvent,
  context: NonNullable<Awaited<ReturnType<typeof notificationsRepository.loadBookingContext>>>
) {
  const hostName = context.host.profile?.fullName ?? "Your host";
  const timeZone = context.guestTimeZone || context.hostTimeZone || "UTC";
  const when = formatDisplayDateTime(context.startTime, timeZone);

  if (event.eventType === "appointment.created") {
    const subject = `Confirmed: ${context.appointmentType.title} with ${hostName}`;
    const text = [
      `Hi ${context.guestName},`,
      "",
      `Your appointment "${context.appointmentType.title}" with ${hostName} is confirmed.`,
      `When: ${when}`,
      `Duration: ${context.appointmentType.durationMinutes} minutes`,
      `Location: ${context.appointmentType.location}`,
      "",
      `Booking Reference: ${context.id}`,
    ].join("\n");

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
        <h2 style="margin-bottom:8px;">Appointment Confirmed</h2>
        <p>Hi ${context.guestName},</p>
        <p>Your <strong>${context.appointmentType.title}</strong> with <strong>${hostName}</strong> is confirmed.</p>
        <div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px;background:#f8fafc;margin:16px 0;">
          <p style="margin:4px 0;"><strong>When:</strong> ${when}</p>
          <p style="margin:4px 0;"><strong>Duration:</strong> ${context.appointmentType.durationMinutes} minutes</p>
          <p style="margin:4px 0;"><strong>Location:</strong> ${context.appointmentType.location}</p>
          <p style="margin:4px 0;"><strong>Reference:</strong> ${context.id}</p>
        </div>
        <p style="color:#64748b;font-size:13px;">Sent by Schedula</p>
      </div>
    `;
    return { subject, text, html };
  }

  const subject = `Cancelled: ${context.appointmentType.title} with ${hostName}`;
  const reasonLine = event.data.cancellationReason
    ? `Reason: ${event.data.cancellationReason}`
    : "No cancellation reason provided.";

  const text = [
    `Hi ${context.guestName},`,
    "",
    `Your appointment "${context.appointmentType.title}" with ${hostName} scheduled for ${when} has been cancelled.`,
    reasonLine,
    "",
    `Booking Reference: ${context.id}`,
  ].join("\n");

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
      <h2 style="margin-bottom:8px;color:#b91c1c;">Appointment Cancelled</h2>
      <p>Hi ${context.guestName},</p>
      <p>Your <strong>${context.appointmentType.title}</strong> with <strong>${hostName}</strong> scheduled for <strong>${when}</strong> has been cancelled.</p>
      <p style="color:#475569;">${reasonLine}</p>
      <p style="color:#64748b;font-size:13px;">Reference: ${context.id}</p>
    </div>
  `;

  return { subject, text, html };
}

export const notificationsService = {
  /**
   * Idempotently processes a validated Kafka appointment event and persists delivery status.
   */
  async processAppointmentEvent(rawPayload: unknown): Promise<{ skipped: boolean }> {
    const event = appointmentEventSchema.parse(rawPayload);

    // Idempotency guard: skip if this eventId was already sent
    const existing = await notificationsRepository.findByEventId(event.eventId);
    if (existing && existing.status === NotificationStatus.SENT) {
      logger.info("Skipping duplicate notification event", {
        eventId: event.eventId,
        eventType: event.eventType,
      });
      return { skipped: true };
    }

    const context = await notificationsRepository.loadBookingContext(event.data.bookingId);
    if (!context) {
      throw new Error(`Booking ${event.data.bookingId} not found for event ${event.eventId}`);
    }

    const { subject, text, html } = buildEmailContent(event, context);
    const defaultChannel = isSmtpConfigured() ? "EMAIL" : "DEV_LOG";

    await notificationsRepository.createOrGetPendingLog({
      bookingId: context.id,
      eventId: event.eventId,
      eventType: event.eventType,
      recipientEmail: event.data.guestEmail,
      channel: defaultChannel,
      subject,
      bodyPreview: text,
    });

    try {
      const sent = await sendNotificationEmail({
        to: event.data.guestEmail,
        subject,
        text,
        html,
      });

      await notificationsRepository.markSent(event.eventId, sent.channel);
      logger.info("Processed appointment notification", {
        eventId: event.eventId,
        bookingId: context.id,
        channel: sent.channel,
      });

      return { skipped: false };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await notificationsRepository.markFailed(event.eventId, message);
      throw err;
    }
  },
};
