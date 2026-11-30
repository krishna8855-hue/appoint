import { z } from "zod";
import {
  APPOINTMENT_CANCELLED_TOPIC,
  appointmentCancelledEventV1Schema,
  type AppointmentCancelledEventV1,
  buildAppointmentCancelledEventV1,
} from "./appointment-cancelled.v1";
import {
  APPOINTMENT_CREATED_TOPIC,
  appointmentCreatedEventV1Schema,
  type AppointmentCreatedEventV1,
  buildAppointmentCreatedEventV1,
} from "./appointment-created.v1";

export const KAFKA_TOPICS = {
  APPOINTMENT_CREATED: APPOINTMENT_CREATED_TOPIC,
  APPOINTMENT_CANCELLED: APPOINTMENT_CANCELLED_TOPIC,
} as const;

export const NOTIFICATION_CONSUMER_GROUP = "notification-service" as const;

export const appointmentEventSchema = z.discriminatedUnion("eventType", [
  appointmentCreatedEventV1Schema,
  appointmentCancelledEventV1Schema,
]);

export type AppointmentEvent = AppointmentCreatedEventV1 | AppointmentCancelledEventV1;

export {
  APPOINTMENT_CREATED_TOPIC,
  APPOINTMENT_CANCELLED_TOPIC,
  appointmentCreatedEventV1Schema,
  appointmentCancelledEventV1Schema,
  buildAppointmentCreatedEventV1,
  buildAppointmentCancelledEventV1,
  type AppointmentCreatedEventV1,
  type AppointmentCancelledEventV1,
};
