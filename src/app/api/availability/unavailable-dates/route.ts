import { requireHostSession } from "@/modules/auth/auth.session";
import { availabilityService } from "@/modules/availability/availability.service";
import { createUnavailableDateSchema } from "@/modules/availability/availability.validation";
import { created, handleApiError, parseJsonBody } from "@/shared/utils/http";

export async function POST(request: Request) {
  try {
    const host = await requireHostSession();
    const body = await parseJsonBody(request, createUnavailableDateSchema);
    const unavailableDate = await availabilityService.addUnavailableDate(host.id, body);
    return created({ unavailableDate });
  } catch (error) {
    return handleApiError(error);
  }
}
