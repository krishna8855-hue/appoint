export interface AvailabilityRuleDto {
  id: string;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  isEnabled: boolean;
  startTime: string;
  endTime: string;
}

export interface AvailabilityBreakDto {
  id: string;
  dayOfWeek: number | null;
  label: string;
  startTime: string;
  endTime: string;
}

export interface UnavailableDateDto {
  id: string;
  date: string;
  reason: string | null;
}

export interface AvailabilityConfigDto {
  timeZone: string;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  rules: AvailabilityRuleDto[];
  breaks: AvailabilityBreakDto[];
  unavailableDates: UnavailableDateDto[];
}

export interface AvailableSlot {
  startTimeUtc: string;
  endTimeUtc: string;
  hostLocalTime: string;
  hostEndTime: string;
}

export interface AvailabilitySlotsResult {
  date: string;
  hostTimeZone: string;
  appointmentTypeId: string;
  durationMinutes: number;
  cacheHit: boolean;
  slots: AvailableSlot[];
}
