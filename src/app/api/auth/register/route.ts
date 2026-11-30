import { enforceRateLimit } from "@/infrastructure/valkey/rate-limit";
import { authService } from "@/modules/auth/auth.service";
import { registerSchema } from "@/modules/auth/auth.validation";
import { created, getClientIp, handleApiError, parseJsonBody } from "@/shared/utils/http";

export async function POST(request: Request) {
  try {
    await enforceRateLimit({
      bucket: "auth-register",
      identifier: getClientIp(request),
      limit: 10,
      windowSeconds: 300,
    });

    const body = await parseJsonBody(request, registerSchema);
    const { token, userId } = await authService.registerHost(body);
    // Set session cookie (httpOnly)
    await setSessionCookie({
      userId,
      email: body.email,
      username: body.username,
    });
    return created({ token, userId });
  } catch (error) {
    return handleApiError(error);
  }
}
