import { z } from "zod";

export const APPOINTMENT_CANCELLED_TOPIC = "appointment-cancelled" as const;

export const appointmentCancelledEventV1Schema = z.object({
  eventId: z.string().min(1),
  eventType: z.literal("appointment.cancelled"),
  eventVersion: z.literal(1),
  occurredAt: z.string().datetime(),
  data: z.object({
    bookingId: z.string().min(1),
    hostId: z.string().min(1),
    guestEmail: z.string().email(),
    appointmentTypeId: z.string().min(1),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    cancelledBy: z.string().min(1),
    cancellationReason: z.string().nullable().optional(),
  }),
});

export type AppointmentCancelledEventV1 = z.infer<typeof appointmentCancelledEventV1Schema>;

export function buildAppointmentCancelledEventV1(params: {
  eventId: string;
  occurredAt: Date;
  bookingId: string;
  hostId: string;
  guestEmail: string;
  appointmentTypeId: string;
  startTime: Date;
  endTime: Date;
  cancelledBy: string;
  cancellationReason?: string | null;
}): AppointmentCancelledEventV1 {
  return appointmentCancelledEventV1Schema.parse({
    eventId: params.eventId,
    eventType: "appointment.cancelled",
    eventVersion: 1,
    occurredAt: params.occurredAt.toISOString(),
    data: {
      bookingId: params.bookingId,
      hostId: params.hostId,
      guestEmail: params.guestEmail,
      appointmentTypeId: params.appointmentTypeId,
      startTime: params.startTime.toISOString(),
      endTime: params.endTime.toISOString(),
      cancelledBy: params.cancelledBy,
      cancellationReason: params.cancellationReason ?? null,
    },
  });
}
