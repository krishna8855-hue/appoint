import { z } from "zod";
import { hexColorSchema } from "@/shared/validation/schemas";

export const createAppointmentTypeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(120, "Title must be 120 characters or fewer"),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be 1000 characters or fewer")
    .optional()
    .nullable(),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(10, "Duration must be at least 10 minutes")
    .max(240, "Duration cannot exceed 240 minutes"),
  location: z
    .string()
    .trim()
    .min(2, "Meeting location or link is required")
    .max(300, "Location must be 300 characters or fewer"),
  color: hexColorSchema.optional().default("#2563EB"),
  isActive: z.boolean().optional().default(true),
});

export const updateAppointmentTypeSchema = createAppointmentTypeSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field must be provided to update"
);
