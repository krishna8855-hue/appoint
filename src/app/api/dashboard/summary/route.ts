// src/app/api/dashboard/summary/route.ts
import { getClientIp, handleApiError, ok } from '@/shared/utils/http';
import { enforceRateLimit } from '@/infrastructure/valkey/rate-limit';
import { bookingsService } from '@/modules/bookings/bookings.service';
import { requireHostSession } from '@/modules/auth/auth.session';

export async function GET() {
  try {
    // Simple rate limit for dashboard stats
    await enforceRateLimit({
      bucket: 'dashboard-summary',
      identifier: await getClientIp?.(new Request('')),
      limit: 20,
      windowSeconds: 60,
    });
    const host = await requireHostSession();
    const stats = await bookingsService.getDashboardStats(host.id, new Date());
    return ok(stats);
  } catch (error) {
    return handleApiError(error);
  }
}
