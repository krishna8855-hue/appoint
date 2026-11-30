import { z } from "zod";

export const APPOINTMENT_CREATED_TOPIC = "appointment-created" as const;

export const appointmentCreatedEventV1Schema = z.object({
  eventId: z.string().min(1),
  eventType: z.literal("appointment.created"),
  eventVersion: z.literal(1),
  occurredAt: z.string().datetime(),
  data: z.object({
    bookingId: z.string().min(1),
    hostId: z.string().min(1),
    guestEmail: z.string().email(),
    appointmentTypeId: z.string().min(1),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
  }),
});

export type AppointmentCreatedEventV1 = z.infer<typeof appointmentCreatedEventV1Schema>;

export function buildAppointmentCreatedEventV1(params: {
  eventId: string;
  occurredAt: Date;
  bookingId: string;
  hostId: string;
  guestEmail: string;
  appointmentTypeId: string;
  startTime: Date;
  endTime: Date;
}): AppointmentCreatedEventV1 {
  return appointmentCreatedEventV1Schema.parse({
    eventId: params.eventId,
    eventType: "appointment.created",
    eventVersion: 1,
    occurredAt: params.occurredAt.toISOString(),
    data: {
      bookingId: params.bookingId,
      hostId: params.hostId,
      guestEmail: params.guestEmail,
      appointmentTypeId: params.appointmentTypeId,
      startTime: params.startTime.toISOString(),
      endTime: params.endTime.toISOString(),
    },
  });
}
