import { z } from "zod";
import { timeZoneSchema, usernameSchema } from "@/shared/validation/schemas";

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name must be 100 characters or fewer"),
  username: usernameSchema,
  profileImage: z
    .string()
    .trim()
    .url("Profile image must be a valid URL")
    .max(500)
    .optional()
    .nullable()
    .or(z.literal("")),
  bio: z
    .string()
    .trim()
    .max(600, "Bio must be 600 characters or fewer")
    .optional()
    .nullable(),
  timeZone: timeZoneSchema,
});
