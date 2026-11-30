import { getPrisma } from "@/infrastructure/postgres/client";

export const appointmentsRepository = {
  async listByHost(hostId: string, onlyActive = false) {
    const prisma = getPrisma();
    return prisma.appointmentType.findMany({
      where: {
        hostId,
        ...(onlyActive ? { isActive: true } : {}),
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    });
  },

  async findByIdForHost(id: string, hostId: string) {
    const prisma = getPrisma();
    return prisma.appointmentType.findFirst({
      where: { id, hostId },
    });
  },

  async findActiveByIdAndHost(id: string, hostId: string) {
    const prisma = getPrisma();
    return prisma.appointmentType.findFirst({
      where: { id, hostId, isActive: true },
    });
  },

  async findBySlug(hostId: string, slug: string) {
    const prisma = getPrisma();
    return prisma.appointmentType.findUnique({
      where: { hostId_slug: { hostId, slug } },
    });
  },

  async countBookingsForType(appointmentTypeId: string) {
    const prisma = getPrisma();
    return prisma.booking.count({
      where: { appointmentTypeId },
    });
  },

  async create(data: {
    hostId: string;
    title: string;
    slug: string;
    description: string | null;
    durationMinutes: number;
    location: string;
    color: string;
    isActive: boolean;
  }) {
    const prisma = getPrisma();
    return prisma.appointmentType.create({ data });
  },

  async update(
    id: string,
    data: Partial<{
      title: string;
      slug: string;
      description: string | null;
      durationMinutes: number;
      location: string;
      color: string;
      isActive: boolean;
    }>
  ) {
    const prisma = getPrisma();
    return prisma.appointmentType.update({
      where: { id },
      data,
    });
  },

  async delete(id: string) {
    const prisma = getPrisma();
    return prisma.appointmentType.delete({
      where: { id },
    });
  },
};
