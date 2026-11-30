import type { BookingStatus } from "@/generated/prisma/client";
import { invalidateAvailabilityForDate } from "@/infrastructure/valkey/cache";
import {
  claimIdempotencyKey,
  completeIdempotencyKey,
  releaseIdempotencyKey,
} from "@/infrastructure/valkey/idempotency";
import { acquireSlotLock, releaseSlotLock } from "@/infrastructure/valkey/locks";
import { enforceRateLimit } from "@/infrastructure/valkey/rate-limit";
import { appointmentsRepository } from "@/modules/appointments/appointments.repository";
import { availabilityService } from "@/modules/availability/availability.service";
import { usersService } from "@/modules/users/users.service";
import { ConflictError, NotFoundError } from "@/shared/errors/app-error";
import { logger } from "@/shared/logger/logger";
import { sanitizeOptionalText, sanitizePlainText } from "@/shared/utils/sanitize";
import {
  assertValidTimeZone,
  formatDateInTimeZone,
  formatTimeInTimeZone,
} from "@/shared/utils/timezone";
import { bookingsRepository } from "./bookings.repository";
import type { BookingDto, DashboardSummaryDto } from "./bookings.types";

type RepoBookingRow = NonNullable<Awaited<ReturnType<typeof bookingsRepository.findPublicById>>>;

function toBookingDto(
  row: RepoBookingRow & {
    history?: Array<{
      id: string;
      previousStatus: BookingStatus | null;
      newStatus: BookingStatus;
      changedBy: string;
      reason: string | null;
      createdAt: Date;
    }>;
  }
): BookingDto {
  return {
    id: row.id,
    hostId: row.hostId,
    appointmentTypeId: row.appointmentTypeId,
    appointmentTitle: row.appointmentType.title,
    appointmentDuration: row.appointmentType.durationMinutes,
    appointmentLocation: row.appointmentType.location,
    appointmentColor: row.appointmentType.color,
    hostName: row.host.profile?.fullName ?? "Host",
    hostUsername: row.host.profile?.username ?? "",
    guestName: row.guestName,
    guestEmail: row.guestEmail,
    guestNotes: row.guestNotes,
    guestTimeZone: row.guestTimeZone,
    hostTimeZone: row.hostTimeZone,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime.toISOString(),
    status: row.status,
    cancellationReason: row.cancellationReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(row.history
      ? {
          history: row.history.map((h) => ({
            id: h.id,
            previousStatus: h.previousStatus,
            newStatus: h.newStatus,
            changedBy: h.changedBy,
            reason: h.reason,
            createdAt: h.createdAt.toISOString(),
          })),
        }
      : {}),
  };
}

export const bookingsService = {
  async createPublicBooking(
    input: {
      hostUsername: string;
      appointmentTypeId: string;
      date: string;
      startTimeUtc: string;
      guestName: string;
      guestEmail: string;
      guestNotes?: string | null;
      guestTimeZone: string;
      idempotencyKey?: string;
    },
    clientIp: string
  ): Promise<{ booking: BookingDto; deduplicated: boolean }> {
    await enforceRateLimit({
      bucket: "public-booking",
      identifier: clientIp,
      limit: 20,
      windowSeconds: 60,
    });

    const idempotencyKey = input.idempotencyKey?.trim() || undefined;
    let claimedIdempotency = false;

    if (idempotencyKey) {
      const claim = await claimIdempotencyKey<{ booking: BookingDto }>(
        "booking",
        idempotencyKey
      );
      if (!claim.isNew && claim.cached?.payload) {
        return {
          booking: claim.cached.payload.booking,
          deduplicated: true,
        };
      }
      claimedIdempotency = claim.isNew;
    }

    const host = await usersService.getPublicHostByUsername(input.hostUsername);
    const appointmentType = await appointmentsRepository.findActiveByIdAndHost(
      input.appointmentTypeId,
      host.hostId
    );
    if (!appointmentType) {
      if (claimedIdempotency && idempotencyKey) {
        await releaseIdempotencyKey("booking", idempotencyKey);
      }
      throw new NotFoundError("Appointment type is unavailable.");
    }

    const slot = await availabilityService
      .assertSlotIsAvailable({
        hostId: host.hostId,
        appointmentTypeId: appointmentType.id,
        date: input.date,
        startTimeUtc: input.startTimeUtc,
      })
      .catch(async (err) => {
        if (claimedIdempotency && idempotencyKey) {
          await releaseIdempotencyKey("booking", idempotencyKey);
        }
        throw err;
      });

    const lock = await acquireSlotLock(host.hostId, input.date, slot.hostLocalTime);
    if (!lock.acquired) {
      if (claimedIdempotency && idempotencyKey) {
        await releaseIdempotencyKey("booking", idempotencyKey);
      }
      throw new ConflictError(
        "This slot is currently being reserved by another guest. Please pick another time."
      );
    }

    try {
      const startTime = new Date(slot.startTimeUtc);
      const endTime = new Date(slot.endTimeUtc);
      const guestTimeZone = assertValidTimeZone(input.guestTimeZone || "UTC");

      const result = await bookingsRepository.createBookingWithOutbox({
        hostId: host.hostId,
        appointmentTypeId: appointmentType.id,
        guestName: sanitizePlainText(input.guestName),
        guestEmail: sanitizePlainText(input.guestEmail).toLowerCase(),
        guestNotes: sanitizeOptionalText(input.guestNotes),
        guestTimeZone,
        hostTimeZone: host.timeZone,
        startTime,
        endTime,
        bufferMinutes: host.bufferMinutes,
        idempotencyKey,
      });

      await invalidateAvailabilityForDate(host.hostId, input.date);

      const bookingDto = toBookingDto(result.booking);
      if (idempotencyKey) {
        await completeIdempotencyKey("booking", idempotencyKey, 201, {
          booking: bookingDto,
        });
      }

      logger.info("Created booking with outbox event", {
        bookingId: bookingDto.id,
        hostId: host.hostId,
        deduplicated: result.deduplicated,
      });

      return { booking: bookingDto, deduplicated: result.deduplicated };
    } catch (err) {
      if (claimedIdempotency && idempotencyKey) {
        await releaseIdempotencyKey("booking", idempotencyKey);
      }
      throw err;
    } finally {
      await releaseSlotLock(lock);
    }
  },

  async getPublicBookingConfirmation(bookingId: string): Promise<BookingDto> {
    const row = await bookingsRepository.findPublicById(bookingId);
    if (!row) {
      throw new NotFoundError("Booking confirmation not found.");
    }
    return toBookingDto(row);
  },

  async getDashboardSummary(hostId: string): Promise<DashboardSummaryDto> {
    const summary = await bookingsRepository.getDashboardStats(hostId, new Date());
    return {
      metrics: summary.metrics,
      upcomingBookings: summary.upcomingBookings.map(toBookingDto),
      recentActivity: summary.recentActivity.map(toBookingDto),
    };
  },

  async listHostBookings(hostId: string, status?: BookingStatus): Promise<BookingDto[]> {
    const rows = await bookingsRepository.listByHost(hostId, status);
    return rows.map(toBookingDto);
  },

  async getHostBookingDetails(hostId: string, bookingId: string): Promise<BookingDto> {
    const row = await bookingsRepository.findByIdForHost(bookingId, hostId);
    if (!row) {
      throw new NotFoundError("Booking not found.");
    }
    return toBookingDto(row);
  },

  async confirmBooking(hostId: string, bookingId: string): Promise<BookingDto> {
    const updated = await bookingsRepository.confirmBooking(hostId, bookingId);
    return toBookingDto(updated);
  },

  async completeBooking(hostId: string, bookingId: string): Promise<BookingDto> {
    const updated = await bookingsRepository.completeBooking(hostId, bookingId);
    return toBookingDto(updated);
  },

  async cancelBooking(
    hostId: string,
    bookingId: string,
    reason?: string | null
  ): Promise<BookingDto> {
    const cleanReason = sanitizeOptionalText(reason);
    const { booking } = await bookingsRepository.cancelBookingWithOutbox(
      hostId,
      bookingId,
      cleanReason
    );

    const hostDate = formatDateInTimeZone(booking.startTime, booking.hostTimeZone);
    await invalidateAvailabilityForDate(hostId, hostDate);

    return toBookingDto(booking);
  },

  async rescheduleBooking(
    hostId: string,
    bookingId: string,
    input: { date: string; startTimeUtc: string }
  ): Promise<BookingDto> {
    const existing = await bookingsRepository.findByIdForHost(bookingId, hostId);
    if (!existing) {
      throw new NotFoundError("Booking not found.");
    }

    const hostProfile = await usersService.getHostProfile(hostId);
    const slot = await availabilityService.assertSlotIsAvailable({
      hostId,
      appointmentTypeId: existing.appointmentTypeId,
      date: input.date,
      startTimeUtc: input.startTimeUtc,
    });

    const lockTime = formatTimeInTimeZone(new Date(slot.startTimeUtc), hostProfile.timeZone);
    const lock = await acquireSlotLock(hostId, input.date, lockTime);
    if (!lock.acquired) {
      throw new ConflictError("The selected slot is currently locked. Please try again.");
    }

    try {
      const result = await bookingsRepository.rescheduleBooking({
        hostId,
        bookingId,
        newStartTime: new Date(slot.startTimeUtc),
        newEndTime: new Date(slot.endTimeUtc),
        bufferMinutes: hostProfile.bufferMinutes,
      });

      const oldDate = formatDateInTimeZone(result.previousStartTime, existing.hostTimeZone);
      await invalidateAvailabilityForDate(hostId, oldDate);
      if (input.date !== oldDate) {
        await invalidateAvailabilityForDate(hostId, input.date);
      }

      return toBookingDto(result.booking);
    } finally {
      await releaseSlotLock(lock);
    }
  },
};
