import {
  getCachedProfile,
  invalidateAllAvailabilityForHost,
  invalidateCachedProfile,
  setCachedProfile,
} from "@/infrastructure/valkey/cache";
import { ConflictError, NotFoundError } from "@/shared/errors/app-error";
import { normalizeUsername, sanitizeOptionalText, sanitizePlainText } from "@/shared/utils/sanitize";
import { assertValidTimeZone } from "@/shared/utils/timezone";
import { setSessionCookie } from "@/modules/auth/auth.session";
import { usersRepository } from "./users.repository";
import type { PublicHostProfile, UpdateProfileInput } from "./users.types";

export const usersService = {
  async getHostProfile(userId: string) {
    const profile = await usersRepository.findProfileByUserId(userId);
    if (!profile) {
      throw new NotFoundError("Host profile not found.");
    }
    return {
      hostId: profile.userId,
      email: profile.user.email,
      fullName: profile.fullName,
      username: profile.username,
      profileImage: profile.profileImage,
      bio: profile.bio,
      timeZone: profile.timeZone,
      bufferMinutes: profile.bufferMinutes,
      minNoticeMinutes: profile.minNoticeMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
    };
  },

  async getPublicHostByUsername(usernameInput: string): Promise<PublicHostProfile> {
    const username = normalizeUsername(usernameInput);
    const cached = await getCachedProfile<PublicHostProfile>(username);
    if (cached) {
      return cached;
    }

    const profile = await usersRepository.findProfileByUsername(username);
    if (!profile) {
      throw new NotFoundError(`Host "${usernameInput}" was not found.`);
    }

    const publicProfile: PublicHostProfile = {
      hostId: profile.userId,
      fullName: profile.fullName,
      username: profile.username,
      profileImage: profile.profileImage,
      bio: profile.bio,
      timeZone: profile.timeZone,
      bufferMinutes: profile.bufferMinutes,
      minNoticeMinutes: profile.minNoticeMinutes,
      maxAdvanceDays: profile.maxAdvanceDays,
    };

    await setCachedProfile(username, publicProfile);
    return publicProfile;
  },

  async updateHostProfile(userId: string, email: string, input: UpdateProfileInput) {
    const current = await usersRepository.findProfileByUserId(userId);
    if (!current) {
      throw new NotFoundError("Host profile not found.");
    }

    const fullName = sanitizePlainText(input.fullName);
    const username = normalizeUsername(input.username);
    const timeZone = assertValidTimeZone(input.timeZone);
    const profileImage = sanitizeOptionalText(input.profileImage);
    const bio = sanitizeOptionalText(input.bio);

    if (username !== current.username) {
      const existing = await usersRepository.findProfileByUsername(username);
      if (existing && existing.userId !== userId) {
        throw new ConflictError("This booking username is already taken.");
      }
    }

    const updated = await usersRepository.updateProfile(userId, {
      fullName,
      username,
      profileImage,
      bio,
      timeZone,
    });

    await invalidateCachedProfile(current.username);
    if (username !== current.username) {
      await invalidateCachedProfile(username);
      await setSessionCookie({ userId, email, username });
    }
    if (timeZone !== current.timeZone) {
      await invalidateAllAvailabilityForHost(userId);
    }

    return {
      hostId: updated.userId,
      email: updated.user.email,
      fullName: updated.fullName,
      username: updated.username,
      profileImage: updated.profileImage,
      bio: updated.bio,
      timeZone: updated.timeZone,
      bufferMinutes: updated.bufferMinutes,
      minNoticeMinutes: updated.minNoticeMinutes,
      maxAdvanceDays: updated.maxAdvanceDays,
    };
  },
};
