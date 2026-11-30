export interface AppointmentTypeDto {
  id: string;
  hostId: string;
  title: string;
  slug: string;
  description: string | null;
  durationMinutes: number;
  location: string;
  color: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAppointmentTypeInput {
  title: string;
  description?: string | null;
  durationMinutes: number;
  location: string;
  color?: string;
  isActive?: boolean;
}

export interface UpdateAppointmentTypeInput {
  title?: string;
  description?: string | null;
  durationMinutes?: number;
  location?: string;
  color?: string;
  isActive?: boolean;
}
