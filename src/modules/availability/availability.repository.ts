import { getPrisma } from "@/infrastructure/postgres/client";

export const availabilityRepository = {
  async getHostAvailabilityBundle(hostId: string) {
    const prisma = getPrisma();
    const [profile, rules, breaks, unavailableDates] = await Promise.all([
      prisma.userProfile.findUnique({ where: { userId: hostId } }),
      prisma.availabilityRule.findMany({
        where: { hostId },
        orderBy: { dayOfWeek: "asc" },
      }),
      prisma.availabilityBreak.findMany({
        where: { hostId },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      }),
      prisma.unavailableDate.findMany({
        where: { hostId },
        orderBy: { date: "asc" },
      }),
    ]);

    return { profile, rules, breaks, unavailableDates };
  },

  async saveAvailabilitySettings(
    hostId: string,
    input: {
      timeZone: string;
      bufferMinutes: number;
      minNoticeMinutes: number;
      maxAdvanceDays: number;
      rules: Array<{
        dayOfWeek: number;
        isEnabled: boolean;
        startTime: string;
        endTime: string;
      }>;
    }
  ) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      await tx.userProfile.update({
        where: { userId: hostId },
        data: {
          timeZone: input.timeZone,
          bufferMinutes: input.bufferMinutes,
          minNoticeMinutes: input.minNoticeMinutes,
          maxAdvanceDays: input.maxAdvanceDays,
        },
      });

      for (const rule of input.rules) {
        await tx.availabilityRule.upsert({
          where: {
            hostId_dayOfWeek: {
              hostId,
              dayOfWeek: rule.dayOfWeek,
            },
          },
          update: {
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          },
          create: {
            hostId,
            dayOfWeek: rule.dayOfWeek,
            isEnabled: rule.isEnabled,
            startTime: rule.startTime,
            endTime: rule.endTime,
          },
        });
      }
    });
  },

  async createBreak(input: {
    hostId: string;
    dayOfWeek: number | null;
    label: string;
    startTime: string;
    endTime: string;
  }) {
    const prisma = getPrisma();
    return prisma.availabilityBreak.create({ data: input });
  },

  async deleteBreak(id: string, hostId: string) {
    const prisma = getPrisma();
    return prisma.availabilityBreak.deleteMany({
      where: { id, hostId },
    });
  },

  async addUnavailableDate(input: {
    hostId: string;
    date: string;
    reason: string | null;
  }) {
    const prisma = getPrisma();
    return prisma.unavailableDate.upsert({
      where: {
        hostId_date: {
          hostId: input.hostId,
          date: input.date,
        },
      },
      update: {
        reason: input.reason,
      },
      create: input,
    });
  },

  async deleteUnavailableDate(id: string, hostId: string) {
    const prisma = getPrisma();
    return prisma.unavailableDate.findFirst({ where: { id, hostId } }).then(async (row) => {
      if (!row) return null;
      await prisma.unavailableDate.delete({ where: { id: row.id } });
      return row;
    });
  },

  async findBookingsInRange(hostId: string, rangeStart: Date, rangeEnd: Date) {
    const prisma = getPrisma();
    return prisma.booking.findMany({
      where: {
        hostId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startTime: { lt: rangeEnd },
        endTime: { gt: rangeStart },
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
      },
      orderBy: { startTime: "asc" },
    });
  },
};
