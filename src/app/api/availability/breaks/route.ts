import { requireHostSession } from "@/modules/auth/auth.session";
import { availabilityService } from "@/modules/availability/availability.service";
import { createBreakSchema } from "@/modules/availability/availability.validation";
import { created, handleApiError, parseJsonBody } from "@/shared/utils/http";

export async function POST(request: Request) {
  try {
    const host = await requireHostSession();
    const body = await parseJsonBody(request, createBreakSchema);
    const createdBreak = await availabilityService.addBreak(host.id, body);
    return created({ breakPeriod: createdBreak });
  } catch (error) {
    return handleApiError(error);
  }
}
