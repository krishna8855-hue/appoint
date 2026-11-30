import { setSessionCookie } from "@/modules/auth/auth.session";

export async function POST(request: Request) {
  try {
    await enforceRateLimit({
      bucket: "auth-login",
      identifier: getClientIp(request),
      limit: 20,
      windowSeconds: 300,
    });

    const body = await parseJsonBody(request, loginSchema);
    const { token, userId } = await authService.loginHost(body);
    // Set session cookie (httpOnly)
    await setSessionCookie({
      userId,
      email: body.email,
      username: "", // username not returned here; fetch from repo if needed
    });
    return ok({ token, userId });
  } catch (error) {
    return handleApiError(error);
  }
}
