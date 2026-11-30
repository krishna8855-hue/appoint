import { enforceRateLimit } from '@/infrastructure/valkey/rate-limit';
import { clearSessionCookie } from '@/modules/auth/auth.session';
import { getClientIp, handleApiError, ok } from '@/shared/utils/http';

// POST /api/auth/logout – clears the HTTP‑only session cookie
export async function POST(request: Request) {
  try {
    // Apply a simple rate‑limit to prevent abuse of the logout endpoint
    await enforceRateLimit({
      bucket: 'auth-logout',
      identifier: getClientIp(request),
      limit: 20,
      windowSeconds: 300,
    });

    await clearSessionCookie();
    // No payload needed; just acknowledge success
    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
