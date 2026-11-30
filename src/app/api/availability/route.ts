import { requireHostSession } from "@/modules/auth/auth.session";
import { availabilityService } from "@/modules/availability/availability.service";
import { updateAvailabilitySettingsSchema } from "@/modules/availability/availability.validation";
import { handleApiError, ok, parseJsonBody } from "@/shared/utils/http";

export async function GET() {
  try {
    const host = await requireHostSession();
    const config = await availabilityService.getHostAvailabilityConfig(host.id);
    return ok({ availability: config });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const host = await requireHostSession();
    const body = await parseJsonBody(request, updateAvailabilitySettingsSchema);
    const config = await availabilityService.updateAvailabilitySettings(host.id, body);
    return ok({ availability: config });
  } catch (error) {
    return handleApiError(error);
  }
}
