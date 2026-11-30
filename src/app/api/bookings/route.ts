import { requireHostSession } from "@/modules/auth/auth.session";
import { bookingsService } from "@/modules/bookings/bookings.service";
import {
  bookingStatusFilterSchema,
  createPublicBookingSchema,
} from "@/modules/bookings/bookings.validation";
import { ValidationError } from "@/shared/errors/app-error";
import { created, getClientIp, handleApiError, ok, parseJsonBody } from "@/shared/utils/http";

export async function GET(request: Request) {
  try {
    const host = await requireHostSession();
    const url = new URL(request.url);
    const rawStatus = url.searchParams.get("status");

    let statusFilter: ReturnType<typeof bookingStatusFilterSchema.parse> = undefined;
    if (rawStatus && rawStatus !== "ALL") {
      const parsed = bookingStatusFilterSchema.safeParse(rawStatus);
      if (!parsed.success) {
        throw new ValidationError(`Invalid booking status filter: ${rawStatus}`);
      }
      statusFilter = parsed.data;
    }

    const bookings = await bookingsService.listHostBookings(host.id, statusFilter);
    return ok({ bookings });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request, createPublicBookingSchema);
    const headerIdempotencyKey = request.headers.get("idempotency-key")?.trim();

    const result = await bookingsService.createPublicBooking(
      {
        ...body,
        idempotencyKey: body.idempotencyKey ?? headerIdempotencyKey,
      },
      getClientIp(request)
    );

    if (result.deduplicated) {
      return ok(result);
    }
    return created(result);
  } catch (error) {
    return handleApiError(error);
  }
}
