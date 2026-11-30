import { requireHostSession } from "@/modules/auth/auth.session";
import { bookingsService } from "@/modules/bookings/bookings.service";
import { cancelBookingSchema } from "@/modules/bookings/bookings.validation";
import { handleApiError, ok, parseJsonBody } from "@/shared/utils/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await requireHostSession();
    const { id } = await context.params;
    const body = await parseJsonBody(request, cancelBookingSchema).catch(() => ({ reason: null }));
    const booking = await bookingsService.cancelBooking(host.id, id, body.reason);
    return ok({ booking });
  } catch (error) {
    return handleApiError(error);
  }
}
