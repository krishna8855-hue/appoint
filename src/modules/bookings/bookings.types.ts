import type { BookingStatus } from "@/generated/prisma/client";

export interface BookingHistoryDto {
  id: string;
  previousStatus: BookingStatus | null;
  newStatus: BookingStatus;
  changedBy: string;
  reason: string | null;
  createdAt: string;
}

export interface BookingDto {
  id: string;
  hostId: string;
  appointmentTypeId: string;
  appointmentTitle: string;
  appointmentDuration: number;
  appointmentLocation: string;
  appointmentColor: string;
  hostName: string;
  hostUsername: string;
  guestName: string;
  guestEmail: string;
  guestNotes: string | null;
  guestTimeZone: string;
  hostTimeZone: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  history?: BookingHistoryDto[];
}

export interface DashboardSummaryDto {
  metrics: {
    total: number;
    upcoming: number;
    completed: number;
    cancelled: number;
    pending: number;
  };
  upcomingBookings: BookingDto[];
  recentActivity: BookingDto[];
}
