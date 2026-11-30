import crypto from "node:crypto";
import { BookingStatus, Prisma } from "@/generated/prisma/client";
import {
  APPOINTMENT_CANCELLED_TOPIC,
  APPOINTMENT_CREATED_TOPIC,
  buildAppointmentCancelledEventV1,
  buildAppointmentCreatedEventV1,
} from "@/events/contracts";
import { getPrisma } from "@/infrastructure/postgres/client";
import { ConflictError, NotFoundError } from "@/shared/errors/app-error";

const bookingWithRelations = {
  appointmentType: {
    select: {
      title: true,
      durationMinutes: true,
      location: true,
      color: true,
    },
  },
  host: {
    select: {
      profile: {
        select: {
          fullName: true,
          username: true,
        },
      },
    },
  },
} satisfies Prisma.BookingInclude;

function isPostgresOverlapOrUniqueError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; meta?: { code?: string } };
  const code = e.code ?? e.meta?.code;
  return code === "23P01" || code === "23505" || code === "P2002";
}

export const bookingsRepository = {
  async findPublicById(bookingId: string) {
    const prisma = getPrisma();
    return prisma.booking.findUnique({
      where: { id: bookingId },
      include: bookingWithRelations,
    });
  },

  async findByIdForHost(bookingId: string, hostId: string) {
    const prisma = getPrisma();
    return prisma.booking.findFirst({
      where: { id: bookingId, hostId },
      include: {
        ...bookingWithRelations,
        history: {
          orderBy: { createdAt: "desc" },
        },
      },
    });
  },

  async listByHost(hostId: string, status?: BookingStatus) {
    const prisma = getPrisma();
    return prisma.booking.findMany({
      where: {
        hostId,
        ...(status ? { status } : {}),
      },
      include: bookingWithRelations,
      orderBy: { startTime: "desc" },
    });
  },

  async getDashboardStats(hostId: string, now: Date) {
    const prisma = getPrisma();
    const [total, upcoming, completed, cancelled, pending, upcomingBookings, recentActivity] =
      await Promise.all([
        prisma.booking.count({ where: { hostId } }),
        prisma.booking.count({
          where: {
            hostId,
            status: { in: ["CONFIRMED", "PENDING"] },
            startTime: { gte: now },
          },
        }),
        prisma.booking.count({ where: { hostId, status: "COMPLETED" } }),
        prisma.booking.count({ where: { hostId, status: "CANCELLED" } }),
        prisma.booking.count({ where: { hostId, status: "PENDING" } }),
        prisma.booking.findMany({
          where: {
            hostId,
            status: { in: ["CONFIRMED", "PENDING"] },
            startTime: { gte: now },
          },
          include: bookingWithRelations,
          orderBy: { startTime: "asc" },
          take: 5,
        }),
        prisma.booking.findMany({
          where: { hostId },
          include: bookingWithRelations,
          orderBy: { updatedAt: "desc" },
          take: 6,
        }),
      ]);

    return {
      metrics: { total, upcoming, completed, cancelled, pending },
      upcomingBookings,
      recentActivity,
    };
  },

  async createBookingWithOutbox(input: {
    hostId: string;
    appointmentTypeId: string;
    guestName: string;
    guestEmail: string;
    guestNotes: string | null;
    guestTimeZone: string;
    hostTimeZone: string;
    startTime: Date;
    endTime: Date;
    bufferMinutes: number;
    idempotencyKey?: string;
  }) {
    const prisma = getPrisma();

    try {
      return await prisma.$transaction(
        async (tx) => {
          // Serialize concurrent booking writes per host at the database level
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.hostId}))`;

          if (input.idempotencyKey) {
            const existingByKey = await tx.booking.findUnique({
              where: { idempotencyKey: input.idempotencyKey },
              include: bookingWithRelations,
            });
            if (existingByKey) {
              return { booking: existingByKey, deduplicated: true };
            }
          }

          const bufferMs = Math.max(0, input.bufferMinutes) * 60_000;
          const paddedStart = new Date(input.startTime.getTime() - bufferMs);
          const paddedEnd = new Date(input.endTime.getTime() + bufferMs);

          const overlapping = await tx.booking.findFirst({
            where: {
              hostId: input.hostId,
              status: { in: ["PENDING", "CONFIRMED"] },
              startTime: { lt: paddedEnd },
              endTime: { gt: paddedStart },
            },
            select: { id: true },
          });

          if (overlapping) {
            throw new ConflictError(
              "This time slot is no longer available due to an overlapping booking."
            );
          }

          const booking = await tx.booking.create({
            data: {
              hostId: input.hostId,
              appointmentTypeId: input.appointmentTypeId,
              guestName: input.guestName,
              guestEmail: input.guestEmail,
              guestNotes: input.guestNotes,
              guestTimeZone: input.guestTimeZone,
              hostTimeZone: input.hostTimeZone,
              startTime: input.startTime,
              endTime: input.endTime,
              status: "CONFIRMED",
              idempotencyKey: input.idempotencyKey ?? null,
            },
            include: bookingWithRelations,
          });

          await tx.bookingHistory.create({
            data: {
              bookingId: booking.id,
              previousStatus: null,
              newStatus: "CONFIRMED",
              changedBy: "guest",
              reason: "Booked via public scheduling link",
            },
          });

          const eventId = crypto.randomUUID();
          const now = new Date();
          const eventPayload = buildAppointmentCreatedEventV1({
            eventId,
            occurredAt: now,
            bookingId: booking.id,
            hostId: booking.hostId,
            guestEmail: booking.guestEmail,
            appointmentTypeId: booking.appointmentTypeId,
            startTime: booking.startTime,
            endTime: booking.endTime,
          });

          await tx.outboxEvent.create({
            data: {
              eventId,
              aggregateType: "Booking",
              aggregateId: booking.id,
              topic: APPOINTMENT_CREATED_TOPIC,
              eventType: eventPayload.eventType,
              eventVersion: eventPayload.eventVersion,
              payload: eventPayload as unknown as Prisma.InputJsonValue,
              status: "PENDING",
            },
          });

          return { booking, deduplicated: false };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5_000,
          timeout: 10_000,
        }
      );
    } catch (err) {
      if (isPostgresOverlapOrUniqueError(err)) {
        throw new ConflictError("This time slot has already been booked.");
      }
      throw err;
    }
  },

  async confirmBooking(hostId: string, bookingId: string) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, hostId },
        include: bookingWithRelations,
      });
      if (!booking) {
        throw new NotFoundError("Booking not found.");
      }
      if (booking.status === "CANCELLED" || booking.status === "COMPLETED") {
        throw new ConflictError(`Cannot confirm a booking that is already ${booking.status}.`);
      }
      if (booking.status === "CONFIRMED") {
        return booking;
      }

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: { status: "CONFIRMED" },
        include: bookingWithRelations,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: booking.id,
          previousStatus: booking.status,
          newStatus: "CONFIRMED",
          changedBy: `host:${hostId}`,
          reason: "Confirmed by host",
        },
      });

      return updated;
    });
  },

  async completeBooking(hostId: string, bookingId: string) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, hostId },
        include: bookingWithRelations,
      });
      if (!booking) {
        throw new NotFoundError("Booking not found.");
      }
      if (booking.status === "CANCELLED") {
        throw new ConflictError("Cannot complete a cancelled booking.");
      }
      if (booking.status === "COMPLETED") {
        return booking;
      }

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: { status: "COMPLETED" },
        include: bookingWithRelations,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: booking.id,
          previousStatus: booking.status,
          newStatus: "COMPLETED",
          changedBy: `host:${hostId}`,
          reason: "Marked as completed by host",
        },
      });

      return updated;
    });
  },

  async cancelBookingWithOutbox(hostId: string, bookingId: string, reason: string | null) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, hostId },
        include: bookingWithRelations,
      });
      if (!booking) {
        throw new NotFoundError("Booking not found.");
      }
      if (booking.status === "CANCELLED") {
        return { booking, alreadyCancelled: true };
      }
      if (booking.status === "COMPLETED") {
        throw new ConflictError("Cannot cancel a completed booking.");
      }

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancellationReason: reason,
        },
        include: bookingWithRelations,
      });

      await tx.bookingHistory.create({
        data: {
          bookingId: booking.id,
          previousStatus: booking.status,
          newStatus: "CANCELLED",
          changedBy: `host:${hostId}`,
          reason: reason ?? "Cancelled by host",
        },
      });

      const eventId = crypto.randomUUID();
      const eventPayload = buildAppointmentCancelledEventV1({
        eventId,
        occurredAt: new Date(),
        bookingId: updated.id,
        hostId: updated.hostId,
        guestEmail: updated.guestEmail,
        appointmentTypeId: updated.appointmentTypeId,
        startTime: updated.startTime,
        endTime: updated.endTime,
        cancelledBy: `host:${hostId}`,
        cancellationReason: reason,
      });

      await tx.outboxEvent.create({
        data: {
          eventId,
          aggregateType: "Booking",
          aggregateId: updated.id,
          topic: APPOINTMENT_CANCELLED_TOPIC,
          eventType: eventPayload.eventType,
          eventVersion: eventPayload.eventVersion,
          payload: eventPayload as unknown as Prisma.InputJsonValue,
          status: "PENDING",
        },
      });

      return { booking: updated, alreadyCancelled: false };
    });
  },

  async rescheduleBooking(input: {
    hostId: string;
    bookingId: string;
    newStartTime: Date;
    newEndTime: Date;
    bufferMinutes: number;
  }) {
    const prisma = getPrisma();

    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.hostId}))`;

        const booking = await tx.booking.findFirst({
          where: { id: input.bookingId, hostId: input.hostId },
          include: bookingWithRelations,
        });
        if (!booking) {
          throw new NotFoundError("Booking not found.");
        }
        if (booking.status === "CANCELLED" || booking.status === "COMPLETED") {
          throw new ConflictError(`Cannot reschedule a ${booking.status.toLowerCase()} booking.`);
        }

        const bufferMs = Math.max(0, input.bufferMinutes) * 60_000;
        const paddedStart = new Date(input.newStartTime.getTime() - bufferMs);
        const paddedEnd = new Date(input.newEndTime.getTime() + bufferMs);

        const overlapping = await tx.booking.findFirst({
          where: {
            hostId: input.hostId,
            id: { not: booking.id },
            status: { in: ["PENDING", "CONFIRMED"] },
            startTime: { lt: paddedEnd },
            endTime: { gt: paddedStart },
          },
          select: { id: true },
        });

        if (overlapping) {
          throw new ConflictError("The target time slot conflicts with another booking.");
        }

        const updated = await tx.booking.update({
          where: { id: booking.id },
          data: {
            startTime: input.newStartTime,
            endTime: input.newEndTime,
            status: "CONFIRMED",
          },
          include: bookingWithRelations,
        });

        await tx.bookingHistory.create({
          data: {
            bookingId: booking.id,
            previousStatus: booking.status,
            newStatus: "CONFIRMED",
            changedBy: `host:${input.hostId}`,
            reason: "Rescheduled by host",
            metadata: {
              previousStartTime: booking.startTime.toISOString(),
              previousEndTime: booking.endTime.toISOString(),
              newStartTime: input.newStartTime.toISOString(),
              newEndTime: input.newEndTime.toISOString(),
            },
          },
        });

        return {
          previousStartTime: booking.startTime,
          booking: updated,
        };
      });
    } catch (err) {
      if (isPostgresOverlapOrUniqueError(err)) {
        throw new ConflictError("The target time slot conflicts with another booking.");
      }
      throw err;
    }
  },
};
