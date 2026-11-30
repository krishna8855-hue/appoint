import { getPrisma } from "@/infrastructure/postgres/client";

const DEFAULT_AVAILABILITY = [
  { dayOfWeek: 0, isEnabled: false, startTime: "09:00", endTime: "17:00" },
  { dayOfWeek: 1, isEnabled: true, startTime: "09:00", endTime: "17:00" },
  { dayOfWeek: 2, isEnabled: true, startTime: "09:00", endTime: "17:00" },
  { dayOfWeek: 3, isEnabled: true, startTime: "09:00", endTime: "17:00" },
  { dayOfWeek: 4, isEnabled: true, startTime: "09:00", endTime: "17:00" },
  { dayOfWeek: 5, isEnabled: true, startTime: "09:00", endTime: "17:00" },
  { dayOfWeek: 6, isEnabled: false, startTime: "09:00", endTime: "17:00" },
];

export const authRepository = {
  async findUserByEmail(email: string) {
    const prisma = getPrisma();
    return prisma.user.findUnique({
      where: { email },
      include: { profile: true },
    });
  },

  async findProfileByUsername(username: string) {
    const prisma = getPrisma();
    return prisma.userProfile.findUnique({
      where: { username },
    });
  },

  async findUserWithProfileById(userId: string) {
    const prisma = getPrisma();
    return prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
  },

  async createHostAccount(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    username: string;
    timeZone: string;
  }) {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash: input.passwordHash,
          profile: {
            create: {
              fullName: input.fullName,
              username: input.username,
              timeZone: input.timeZone,
              bio: `Book time with ${input.fullName} on Schedula.`,
            },
          },
          availabilityRules: {
            createMany: {
              data: DEFAULT_AVAILABILITY,
            },
          },
        },
        include: {
          profile: true,
        },
      });

      return user;
    });
  },
};
