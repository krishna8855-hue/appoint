import {
  getCachedAvailability,
  invalidateAllAvailabilityForHost,
  invalidateAvailabilityForDate,
  invalidateCachedProfile,
  setCachedAvailability,
} from "@/infrastructure/valkey/cache";
import { appointmentsRepository } from "@/modules/appointments/appointments.repository";
import { NotFoundError, ValidationError } from "@/shared/errors/app-error";
import { sanitizeOptionalText, sanitizePlainText } from "@/shared/utils/sanitize";
import {
  assertValidTimeZone,
  getDayOfWeekForDate,
  parseDateParts,
  zonedDateTimeToUtc,
} from "@/shared/utils/timezone";
import { availabilityRepository } from "./availability.repository";
import type {
  AvailabilityConfigDto,
  AvailabilitySlotsResult,
  AvailableSlot,
} from "./availability.types";
import { calculateAvailableSlots } from "./slot-calculator";

export const availabilityService = {
  async getHostAvailabilityConfig(hostId: string): Promise<AvailabilityConfigDto> {
    const bundle = await availabilityRepository.getHostAvailabilityBundle(hostId);
    if (!bundle.profile) {
      throw new NotFoundError("Host profile not found.");
    }

    return {
      timeZone: bundle.profile.timeZone,
      bufferMinutes: bundle.profile.bufferMinutes,
      minNoticeMinutes: bundle.profile.minNoticeMinutes,
      maxAdvanceDays: bundle.profile.maxAdvanceDays,
      rules: bundle.rules.map((r) => ({
        id: r.id,
        dayOfWeek: r.dayOfWeek,
        isEnabled: r.isEnabled,
        startTime: r.startTime,
        endTime: r.endTime,
      })),
      breaks: bundle.breaks.map((b) => ({
        id: b.id,
        dayOfWeek: b.dayOfWeek,
        label: b.label,
        startTime: b.startTime,
        endTime: b.endTime,
      })),
      unavailableDates: bundle.unavailableDates.map((u) => ({
        id: u.id,
        date: u.date,
        reason: u.reason,
      })),
    };
  },

  async updateAvailabilitySettings(
    hostId: string,
    input: {
      timeZone: string;
      bufferMinutes: number;
      minNoticeMinutes: number;
      maxAdvanceDays: number;
      rules: Array<{
        dayOfWeek: number;
        isEnabled: boolean;
        startTime: string;
        endTime: string;
      }>;
    }
  ): Promise<AvailabilityConfigDto> {
    const timeZone = assertValidTimeZone(input.timeZone);
    const bundle = await availabilityRepository.getHostAvailabilityBundle(hostId);
    if (!bundle.profile) {
      throw new NotFoundError("Host profile not found.");
    }

    await availabilityRepository.saveAvailabilitySettings(hostId, {
      ...input,
      timeZone,
    });

    await Promise.all([
      invalidateAllAvailabilityForHost(hostId),
      invalidateCachedProfile(bundle.profile.username),
    ]);

    return this.getHostAvailabilityConfig(hostId);
  },

  async addBreak(
    hostId: string,
    input: {
      dayOfWeek?: number | null;
      label: string;
      startTime: string;
      endTime: string;
    }
  ) {
    const created = await availabilityRepository.createBreak({
      hostId,
      dayOfWeek: input.dayOfWeek ?? null,
      label: sanitizePlainText(input.label),
      startTime: input.startTime,
      endTime: input.endTime,
    });

    await invalidateAllAvailabilityForHost(hostId);
    return created;
  },

  async removeBreak(hostId: string, breakId: string) {
    const result = await availabilityRepository.deleteBreak(breakId, hostId);
    if (result.count === 0) {
      throw new NotFoundError("Break period not found.");
    }
    await invalidateAllAvailabilityForHost(hostId);
  },

  async addUnavailableDate(hostId: string, input: { date: string; reason?: string | null }) {
    parseDateParts(input.date);
    const record = await availabilityRepository.addUnavailableDate({
      hostId,
      date: input.date,
      reason: sanitizeOptionalText(input.reason),
    });
    await invalidateAvailabilityForDate(hostId, input.date);
    return record;
  },

  async removeUnavailableDate(hostId: string, id: string) {
    const removed = await availabilityRepository.deleteUnavailableDate(id, hostId);
    if (!removed) {
      throw new NotFoundError("Unavailable date not found.");
    }
    await invalidateAvailabilityForDate(hostId, removed.date);
  },

  async getAvailableSlots(params: {
    hostId: string;
    appointmentTypeId: string;
    date: string;
    bypassCache?: boolean;
  }): Promise<AvailabilitySlotsResult> {
    parseDateParts(params.date);
    const now = new Date();

    const [appointmentType, bundle] = await Promise.all([
      appointmentsRepository.findActiveByIdAndHost(params.appointmentTypeId, params.hostId),
      availabilityRepository.getHostAvailabilityBundle(params.hostId),
    ]);

    if (!bundle.profile) {
      throw new NotFoundError("Host not found.");
    }
    if (!appointmentType) {
      throw new NotFoundError("Active appointment type not found.");
    }

    const hostTimeZone = bundle.profile.timeZone;
    const minNoticeMs = Math.max(0, bundle.profile.minNoticeMinutes) * 60_000;

    if (!params.bypassCache) {
      const cached = await getCachedAvailability<AvailableSlot[]>(
        params.hostId,
        params.date,
        appointmentType.id
      );
      if (cached) {
        // Re-apply minNotice filter on cached slots so cached hits stay accurate to the second
        const earliestMs = now.getTime() + minNoticeMs;
        const freshSlots = cached.filter((s) => new Date(s.startTimeUtc).getTime() >= earliestMs);
        return {
          date: params.date,
          hostTimeZone,
          appointmentTypeId: appointmentType.id,
          durationMinutes: appointmentType.durationMinutes,
          cacheHit: true,
          slots: freshSlots,
        };
      }
    }

    const dayOfWeek = getDayOfWeekForDate(params.date, hostTimeZone);
    const rule = bundle.rules.find((r) => r.dayOfWeek === dayOfWeek) ?? null;
    const isUnavailableDate = bundle.unavailableDates.some((u) => u.date === params.date);

    // Fetch existing bookings spanning [dayStart - buffer, dayEnd + buffer]
    const dayStartUtc = zonedDateTimeToUtc(params.date, 0, hostTimeZone);
    const dayEndUtc = new Date(dayStartUtc.getTime() + 24 * 60 * 60_000);
    const bufferPadMs = (bundle.profile.bufferMinutes + 60) * 60_000;

    const existingBookings = await availabilityRepository.findBookingsInRange(
      params.hostId,
      new Date(dayStartUtc.getTime() - bufferPadMs),
      new Date(dayEndUtc.getTime() + bufferPadMs)
    );

    const slots = calculateAvailableSlots({
      date: params.date,
      hostTimeZone,
      durationMinutes: appointmentType.durationMinutes,
      bufferMinutes: bundle.profile.bufferMinutes,
      minNoticeMinutes: bundle.profile.minNoticeMinutes,
      maxAdvanceDays: bundle.profile.maxAdvanceDays,
      now,
      rule: rule
        ? {
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          }
        : null,
      breaks: bundle.breaks.map((b) => ({
        dayOfWeek: b.dayOfWeek,
        startTime: b.startTime,
        endTime: b.endTime,
      })),
      dayOfWeek,
      isUnavailableDate,
      existingBookings,
    });

    await setCachedAvailability(params.hostId, params.date, appointmentType.id, slots);

    return {
      date: params.date,
      hostTimeZone,
      appointmentTypeId: appointmentType.id,
      durationMinutes: appointmentType.durationMinutes,
      cacheHit: false,
      slots,
    };
  },

  async assertSlotIsAvailable(params: {
    hostId: string;
    appointmentTypeId: string;
    date: string;
    startTimeUtc: string;
  }): Promise<AvailableSlot> {
    const result = await this.getAvailableSlots({
      hostId: params.hostId,
      appointmentTypeId: params.appointmentTypeId,
      date: params.date,
      bypassCache: true,
    });

    const targetMs = new Date(params.startTimeUtc).getTime();
    const matched = result.slots.find((s) => new Date(s.startTimeUtc).getTime() === targetMs);
    if (!matched) {
      throw new ValidationError(
        "The selected time slot is no longer available. Please choose another slot."
      );
    }
    return matched;
  },
};
