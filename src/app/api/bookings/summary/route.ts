import { requireHostSession } from "@/modules/auth/auth.session";
import { bookingsService } from "@/modules/bookings/bookings.service";
import { handleApiError, ok } from "@/shared/utils/http";

export async function GET() {
  try {
    const host = await requireHostSession();
    const summary = await bookingsService.getDashboardSummary(host.id);
    return ok(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
