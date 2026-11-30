import { z } from "zod";
import { dateStringSchema, timeStringSchema, timeZoneSchema } from "@/shared/validation/schemas";
import { parseTimeToMinutes } from "@/shared/utils/timezone";

export const availabilityRuleInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    isEnabled: z.boolean(),
    startTime: timeStringSchema,
    endTime: timeStringSchema,
  })
  .refine(
    (rule) => !rule.isEnabled || parseTimeToMinutes(rule.endTime) > parseTimeToMinutes(rule.startTime),
    "End time must be after start time for enabled days"
  );

export const updateAvailabilitySettingsSchema = z.object({
  timeZone: timeZoneSchema,
  bufferMinutes: z.coerce.number().int().min(0).max(120),
  minNoticeMinutes: z.coerce.number().int().min(0).max(10080),
  maxAdvanceDays: z.coerce.number().int().min(1).max(365),
  rules: z.array(availabilityRuleInputSchema).min(1).max(7),
});

export const createBreakSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
    label: z.string().trim().min(1, "Label is required").max(80).default("Break"),
    startTime: timeStringSchema,
    endTime: timeStringSchema,
  })
  .refine(
    (b) => parseTimeToMinutes(b.endTime) > parseTimeToMinutes(b.startTime),
    "Break end time must be after start time"
  );

export const createUnavailableDateSchema = z.object({
  date: dateStringSchema,
  reason: z.string().trim().max(200).optional().nullable(),
});
