import { z } from "zod";
import { BookingStatus } from "@/generated/prisma/client";
import { dateStringSchema, timeZoneSchema } from "@/shared/validation/schemas";

export const createPublicBookingSchema = z.object({
  hostUsername: z.string().trim().min(1, "Host username is required"),
  appointmentTypeId: z.string().trim().min(1, "Appointment type is required"),
  date: dateStringSchema,
  startTimeUtc: z.string().datetime({ message: "Valid ISO start time is required" }),
  guestName: z
    .string()
    .trim()
    .min(2, "Your name must be at least 2 characters")
    .max(100, "Name must be 100 characters or fewer"),
  guestEmail: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  guestNotes: z
    .string()
    .trim()
    .max(1000, "Notes must be 1000 characters or fewer")
    .optional()
    .nullable(),
  guestTimeZone: timeZoneSchema.default("UTC"),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
});

export const rescheduleBookingSchema = z.object({
  date: dateStringSchema,
  startTimeUtc: z.string().datetime({ message: "Valid ISO start time is required" }),
});

export const bookingStatusFilterSchema = z.nativeEnum(BookingStatus).optional();
