import { NotificationStatus } from "@/generated/prisma/client";
import { getPrisma } from "@/infrastructure/postgres/client";

export const notificationsRepository = {
  async findByEventId(eventId: string) {
    const prisma = getPrisma();
    return prisma.notificationLog.findUnique({
      where: { eventId },
    });
  },

  async loadBookingContext(bookingId: string) {
    const prisma = getPrisma();
    return prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        appointmentType: true,
        host: {
          include: {
            profile: true,
          },
        },
      },
    });
  },

  async createOrGetPendingLog(input: {
    bookingId: string;
    eventId: string;
    eventType: string;
    recipientEmail: string;
    channel: string;
    subject: string;
    bodyPreview: string;
  }) {
    const prisma = getPrisma();
    return prisma.notificationLog.upsert({
      where: { eventId: input.eventId },
      update: {},
      create: {
        ...input,
        status: NotificationStatus.PENDING,
      },
    });
  },

  async markSent(eventId: string, channel: string) {
    const prisma = getPrisma();
    return prisma.notificationLog.update({
      where: { eventId },
      data: {
        status: NotificationStatus.SENT,
        channel,
        attempts: { increment: 1 },
        sentAt: new Date(),
        errorMessage: null,
      },
    });
  },

  async markFailed(eventId: string, errorMessage: string) {
    const prisma = getPrisma();
    return prisma.notificationLog.update({
      where: { eventId },
      data: {
        status: NotificationStatus.FAILED,
        attempts: { increment: 1 },
        errorMessage,
      },
    });
  },
};
