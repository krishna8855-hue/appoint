import { invalidateAllAvailabilityForHost } from "@/infrastructure/valkey/cache";
import { ConflictError, NotFoundError } from "@/shared/errors/app-error";
import { sanitizeOptionalText, sanitizePlainText, slugify } from "@/shared/utils/sanitize";
import { appointmentsRepository } from "./appointments.repository";
import type {
  AppointmentTypeDto,
  CreateAppointmentTypeInput,
  UpdateAppointmentTypeInput,
} from "./appointments.types";

function toDto(row: {
  id: string;
  hostId: string;
  title: string;
  slug: string;
  description: string | null;
  durationMinutes: number;
  location: string;
  color: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): AppointmentTypeDto {
  return {
    id: row.id,
    hostId: row.hostId,
    title: row.title,
    slug: row.slug,
    description: row.description,
    durationMinutes: row.durationMinutes,
    location: row.location,
    color: row.color,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function generateUniqueSlug(hostId: string, title: string, excludeId?: string): Promise<string> {
  const base = slugify(title);
  let candidate = base;
  let counter = 2;

  while (true) {
    const existing = await appointmentsRepository.findBySlug(hostId, candidate);
    if (!existing || existing.id === excludeId) {
      return candidate;
    }
    candidate = `${base}-${counter}`;
    counter += 1;
  }
}

export const appointmentsService = {
  async listHostAppointmentTypes(hostId: string): Promise<AppointmentTypeDto[]> {
    const rows = await appointmentsRepository.listByHost(hostId, false);
    return rows.map(toDto);
  },

  async listPublicAppointmentTypes(hostId: string): Promise<AppointmentTypeDto[]> {
    const rows = await appointmentsRepository.listByHost(hostId, true);
    return rows.map(toDto);
  },

  async getHostAppointmentType(hostId: string, id: string): Promise<AppointmentTypeDto> {
    const row = await appointmentsRepository.findByIdForHost(id, hostId);
    if (!row) {
      throw new NotFoundError("Appointment type not found.");
    }
    return toDto(row);
  },

  async createAppointmentType(
    hostId: string,
    input: CreateAppointmentTypeInput
  ): Promise<AppointmentTypeDto> {
    const title = sanitizePlainText(input.title);
    const location = sanitizePlainText(input.location);
    const description = sanitizeOptionalText(input.description);
    const slug = await generateUniqueSlug(hostId, title);

    const created = await appointmentsRepository.create({
      hostId,
      title,
      slug,
      description,
      durationMinutes: input.durationMinutes,
      location,
      color: input.color ?? "#2563EB",
      isActive: input.isActive ?? true,
    });

    await invalidateAllAvailabilityForHost(hostId);
    return toDto(created);
  },

  async updateAppointmentType(
    hostId: string,
    id: string,
    input: UpdateAppointmentTypeInput
  ): Promise<AppointmentTypeDto> {
    const existing = await appointmentsRepository.findByIdForHost(id, hostId);
    if (!existing) {
      throw new NotFoundError("Appointment type not found.");
    }

    const updateData: Parameters<typeof appointmentsRepository.update>[1] = {};

    if (input.title !== undefined) {
      const cleanTitle = sanitizePlainText(input.title);
      updateData.title = cleanTitle;
      if (cleanTitle !== existing.title) {
        updateData.slug = await generateUniqueSlug(hostId, cleanTitle, id);
      }
    }
    if (input.description !== undefined) {
      updateData.description = sanitizeOptionalText(input.description);
    }
    if (input.durationMinutes !== undefined) {
      updateData.durationMinutes = input.durationMinutes;
    }
    if (input.location !== undefined) {
      updateData.location = sanitizePlainText(input.location);
    }
    if (input.color !== undefined) {
      updateData.color = input.color;
    }
    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
    }

    const updated = await appointmentsRepository.update(id, updateData);
    await invalidateAllAvailabilityForHost(hostId);
    return toDto(updated);
  },

  async deleteAppointmentType(hostId: string, id: string): Promise<void> {
    const existing = await appointmentsRepository.findByIdForHost(id, hostId);
    if (!existing) {
      throw new NotFoundError("Appointment type not found.");
    }

    const bookingCount = await appointmentsRepository.countBookingsForType(id);
    if (bookingCount > 0) {
      throw new ConflictError(
        "Cannot delete an appointment type with existing bookings. Deactivate it instead."
      );
    }

    await appointmentsRepository.delete(id);
    await invalidateAllAvailabilityForHost(hostId);
  },
};
