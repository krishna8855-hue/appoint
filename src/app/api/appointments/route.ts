import { appointmentsService } from "@/modules/appointments/appointments.service";
import { createAppointmentTypeSchema } from "@/modules/appointments/appointments.validation";
import { requireHostSession } from "@/modules/auth/auth.session";
import { created, handleApiError, ok, parseJsonBody } from "@/shared/utils/http";

export async function GET() {
  try {
    const host = await requireHostSession();
    const appointmentTypes = await appointmentsService.listHostAppointmentTypes(host.id);
    return ok({ appointmentTypes });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const host = await requireHostSession();
    const body = await parseJsonBody(request, createAppointmentTypeSchema);
    const appointmentType = await appointmentsService.createAppointmentType(host.id, body);
    return created({ appointmentType });
  } catch (error) {
    return handleApiError(error);
  }
}
