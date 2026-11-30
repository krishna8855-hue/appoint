import { z } from "zod";
import { isValidTimeZone } from "@/shared/utils/timezone";

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be in HH:mm (24-hour) format");

export const timeZoneSchema = z
  .string()
  .min(1, "Time zone is required")
  .refine(isValidTimeZone, "Invalid IANA time zone");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(40, "Username must be 40 characters or fewer")
  .regex(
    /^[a-z0-9][a-z0-9_-]*[a-z0-9]$/,
    "Username may only contain lowercase letters, numbers, hyphens, and underscores"
  );

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a 6-digit hex code (e.g. #2563EB)");
