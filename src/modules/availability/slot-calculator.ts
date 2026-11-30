import {
  formatDateInTimeZone,
  formatMinutesToTime,
  parseDateParts,
  parseTimeToMinutes,
  zonedDateTimeToUtc,
} from "@/shared/utils/timezone";
import type { AvailableSlot } from "./availability.types";

export interface SlotCalculationInput {
  date: string; // YYYY-MM-DD in hostTimeZone
  hostTimeZone: string;
  durationMinutes: number;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  now: Date;
  rule: {
    isEnabled: boolean;
    startTime: string;
    endTime: string;
  } | null;
  breaks: Array<{
    dayOfWeek: number | null;
    startTime: string;
    endTime: string;
  }>;
  dayOfWeek: number;
  isUnavailableDate: boolean;
  existingBookings: Array<{
    startTime: Date;
    endTime: Date;
  }>;
}

function calendarDayDiff(fromDateStr: string, toDateStr: string): number {
  const a = parseDateParts(fromDateStr);
  const b = parseDateParts(toDateStr);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86_400_000);
}

/**
 * Pure deterministic slot calculation engine.
 * Calculates slots in the host's configured timezone while comparing against UTC booking timestamps.
 */
export function calculateAvailableSlots(input: SlotCalculationInput): AvailableSlot[] {
  if (input.isUnavailableDate || !input.rule || !input.rule.isEnabled) {
    return [];
  }

  const todayHostDate = formatDateInTimeZone(input.now, input.hostTimeZone);
  const daysFromToday = calendarDayDiff(todayHostDate, input.date);
  if (daysFromToday < 0 || daysFromToday > input.maxAdvanceDays) {
    return [];
  }

  const ruleStartMin = parseTimeToMinutes(input.rule.startTime);
  const ruleEndMin = parseTimeToMinutes(input.rule.endTime);
  if (ruleEndMin <= ruleStartMin || input.durationMinutes <= 0) {
    return [];
  }

  const relevantBreaks = input.breaks
    .filter((b) => b.dayOfWeek === null || b.dayOfWeek === input.dayOfWeek)
    .map((b) => ({
      startMin: parseTimeToMinutes(b.startTime),
      endMin: parseTimeToMinutes(b.endTime),
    }))
    .filter((b) => b.endMin > b.startMin);

  const stepMinutes =
    input.durationMinutes % 30 === 0 && input.bufferMinutes % 30 === 0
      ? 30
      : input.durationMinutes % 15 === 0
        ? 15
        : Math.max(10, Math.min(30, input.durationMinutes));

  const bufferMs = Math.max(0, input.bufferMinutes) * 60_000;
  const earliestAllowedMs = input.now.getTime() + Math.max(0, input.minNoticeMinutes) * 60_000;
  const slots: AvailableSlot[] = [];

  for (
    let startMin = ruleStartMin;
    startMin + input.durationMinutes <= ruleEndMin;
    startMin += stepMinutes
  ) {
    const endMin = startMin + input.durationMinutes;

    // 1. Exclude slots intersecting any break period
    const hitsBreak = relevantBreaks.some(
      (brk) => startMin < brk.endMin && endMin > brk.startMin
    );
    if (hitsBreak) continue;

    // 2. Convert host wall-clock window to UTC instants (DST-aware)
    const slotStartUtc = zonedDateTimeToUtc(input.date, startMin, input.hostTimeZone);
    const slotEndUtc = new Date(slotStartUtc.getTime() + input.durationMinutes * 60_000);

    // 3. Enforce minimum booking notice
    if (slotStartUtc.getTime() < earliestAllowedMs) {
      continue;
    }

    // 4. Exclude slots overlapping existing active bookings + buffer before & after
    const slotStartMs = slotStartUtc.getTime();
    const slotEndMs = slotEndUtc.getTime();
    const hitsBooking = input.existingBookings.some((booking) => {
      const blockedStart = booking.startTime.getTime() - bufferMs;
      const blockedEnd = booking.endTime.getTime() + bufferMs;
      return slotStartMs < blockedEnd && slotEndMs > blockedStart;
    });
    if (hitsBooking) continue;

    slots.push({
      startTimeUtc: slotStartUtc.toISOString(),
      endTimeUtc: slotEndUtc.toISOString(),
      hostLocalTime: formatMinutesToTime(startMin),
      hostEndTime: formatMinutesToTime(endMin),
    });
  }

  return slots;
}
