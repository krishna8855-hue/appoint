import { appointmentsService } from "@/modules/appointments/appointments.service";
import { usersService } from "@/modules/users/users.service";
import { handleApiError, ok } from "@/shared/utils/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await context.params;
    const host = await usersService.getPublicHostByUsername(username);
    const appointmentTypes = await appointmentsService.listPublicAppointmentTypes(host.hostId);
    return ok({ host, appointmentTypes });
  } catch (error) {
    return handleApiError(error);
  }
}
