import { ValidationError } from "@/shared/errors/app-error";

export function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function assertValidTimeZone(timeZone: string): string {
  if (!isValidTimeZone(timeZone)) {
    throw new ValidationError(`Invalid IANA time zone: ${timeZone}`);
  }
  return timeZone;
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new ValidationError(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new ValidationError(`Invalid calendar date: ${dateStr}`);
  }
  return { year, month, day };
}

export function parseTimeToMinutes(timeStr: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr);
  if (!match) {
    throw new ValidationError(`Invalid time format "${timeStr}". Expected HH:mm (24h).`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  assertValidTimeZone(timeZone);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      lookup[part.type] = part.value;
    }
  }

  return {
    year: Number(lookup.year),
    month: Number(lookup.month),
    day: Number(lookup.day),
    hour: Number(lookup.hour) % 24,
    minute: Number(lookup.minute),
    second: Number(lookup.second),
    weekday: WEEKDAY_MAP[lookup.weekday] ?? 0,
  };
}

/**
 * Computes the timezone offset in milliseconds (zonedWallClock - UTC) at a given UTC instant.
 */
function getTimeZoneOffsetMs(utcDate: Date, timeZone: string): number {
  const p = getZonedParts(utcDate, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
  return asUtc - Math.floor(utcDate.getTime() / 1000) * 1000;
}

/**
 * Converts a local wall-clock date (YYYY-MM-DD) + minutes from midnight in `timeZone`
 * into an exact UTC Date, accounting for DST transitions.
 */
export function zonedDateTimeToUtc(
  dateStr: string,
  minutesFromMidnight: number,
  timeZone: string
): Date {
  const { year, month, day } = parseDateParts(dateStr);
  assertValidTimeZone(timeZone);

  const hour = Math.floor(minutesFromMidnight / 60);
  const minute = minutesFromMidnight % 60;

  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const offset1 = getTimeZoneOffsetMs(new Date(utcGuess), timeZone);
  const candidate1 = utcGuess - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(candidate1), timeZone);
  return new Date(utcGuess - offset2);
}

/**
 * Formats a UTC Date into YYYY-MM-DD in the specified timezone.
 */
export function formatDateInTimeZone(date: Date, timeZone: string): string {
  const p = getZonedParts(date, timeZone);
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(
    p.day
  ).padStart(2, "0")}`;
}

/**
 * Formats a UTC Date into HH:mm in the specified timezone.
 */
export function formatTimeInTimeZone(date: Date, timeZone: string): string {
  const p = getZonedParts(date, timeZone);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/**
 * Returns the day of week (0 = Sun .. 6 = Sat) for YYYY-MM-DD in the given timezone.
 */
export function getDayOfWeekForDate(dateStr: string, timeZone: string): number {
  const midday = zonedDateTimeToUtc(dateStr, 12 * 60, timeZone);
  return getZonedParts(midday, timeZone).weekday;
}

/**
 * Formats a human-readable date & time range for emails and confirmation screens.
 */
export function formatDisplayDateTime(date: Date, timeZone: string): string {
  assertValidTimeZone(timeZone);
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}
