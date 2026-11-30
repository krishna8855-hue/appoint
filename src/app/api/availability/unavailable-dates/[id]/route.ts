import { requireHostSession } from "@/modules/auth/auth.session";
import { availabilityService } from "@/modules/availability/availability.service";
import { handleApiError, ok } from "@/shared/utils/http";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await requireHostSession();
    const { id } = await context.params;
    await availabilityService.removeUnavailableDate(host.id, id);
    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
