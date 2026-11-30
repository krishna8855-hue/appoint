import { z } from "zod";
import { enforceRateLimit } from "@/infrastructure/valkey/rate-limit";
import { availabilityService } from "@/modules/availability/availability.service";
import { usersService } from "@/modules/users/users.service";
import { ValidationError } from "@/shared/errors/app-error";
import { getClientIp, handleApiError, ok } from "@/shared/utils/http";
import { dateStringSchema } from "@/shared/validation/schemas";

const querySchema = z.object({
  username: z.string().trim().min(1, "username is required"),
  appointmentTypeId: z.string().trim().min(1, "appointmentTypeId is required"),
  date: dateStringSchema,
});

export async function GET(request: Request) {
  try {
    await enforceRateLimit({
      bucket: "public-slots",
      identifier: getClientIp(request),
      limit: 120,
      windowSeconds: 60,
    });

    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      username: url.searchParams.get("username") ?? "",
      appointmentTypeId: url.searchParams.get("appointmentTypeId") ?? "",
      date: url.searchParams.get("date") ?? "",
    });

    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid query parameters");
    }

    const host = await usersService.getPublicHostByUsername(parsed.data.username);
    const result = await availabilityService.getAvailableSlots({
      hostId: host.hostId,
      appointmentTypeId: parsed.data.appointmentTypeId,
      date: parsed.data.date,
    });

    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
