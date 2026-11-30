import { getPrisma } from "@/infrastructure/postgres/client";

export const usersRepository = {
  async findProfileByUserId(userId: string) {
    const prisma = getPrisma();
    return prisma.userProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: { id: true, email: true, createdAt: true },
        },
      },
    });
  },

  async findProfileByUsername(username: string) {
    const prisma = getPrisma();
    return prisma.userProfile.findUnique({
      where: { username },
    });
  },

  async updateProfile(
    userId: string,
    data: {
      fullName: string;
      username: string;
      profileImage: string | null;
      bio: string | null;
      timeZone: string;
    }
  ) {
    const prisma = getPrisma();
    return prisma.userProfile.update({
      where: { userId },
      data,
      include: {
        user: {
          select: { id: true, email: true },
        },
      },
    });
  },
};
