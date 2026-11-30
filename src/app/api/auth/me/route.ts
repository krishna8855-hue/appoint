import { requireHostSession } from "@/modules/auth/auth.session";
import { usersService } from "@/modules/users/users.service";
import { updateProfileSchema } from "@/modules/users/users.validation";
import { handleApiError, ok, parseJsonBody } from "@/shared/utils/http";

export async function GET() {
  try {
    const host = await requireHostSession();
    const profile = await usersService.getHostProfile(host.id);
    return ok({ profile });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const host = await requireHostSession();
    const body = await parseJsonBody(request, updateProfileSchema);
    const profile = await usersService.updateHostProfile(host.id, host.email, body);
    return ok({ profile });
  } catch (error) {
    return handleApiError(error);
  }
}
