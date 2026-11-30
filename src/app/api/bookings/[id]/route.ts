import { requireHostSession } from "@/modules/auth/auth.session";
import { bookingsService } from "@/modules/bookings/bookings.service";
import { handleApiError, ok } from "@/shared/utils/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await requireHostSession();
    const { id } = await context.params;
    const booking = await bookingsService.getHostBookingDetails(host.id, id);
    return ok({ booking });
  } catch (error) {
    return handleApiError(error);
  }
}
