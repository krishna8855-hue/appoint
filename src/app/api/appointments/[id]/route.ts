import { appointmentsService } from "@/modules/appointments/appointments.service";
import { updateAppointmentTypeSchema } from "@/modules/appointments/appointments.validation";
import { requireHostSession } from "@/modules/auth/auth.session";
import { handleApiError, ok, parseJsonBody } from "@/shared/utils/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await requireHostSession();
    const { id } = await context.params;
    const appointmentType = await appointmentsService.getHostAppointmentType(host.id, id);
    return ok({ appointmentType });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await requireHostSession();
    const { id } = await context.params;
    const body = await parseJsonBody(request, updateAppointmentTypeSchema);
    const appointmentType = await appointmentsService.updateAppointmentType(host.id, id, body);
    return ok({ appointmentType });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const host = await requireHostSession();
    const { id } = await context.params;
    await appointmentsService.deleteAppointmentType(host.id, id);
    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
