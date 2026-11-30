// src/modules/auth/auth.service.ts
import { authRepository } from "@/modules/auth/auth.repository";
import bcrypt from "bcryptjs";
import { signJwt, verifyJwt } from "@/shared/utils/jwt";
import { RegisterHostInput, LoginHostInput } from "./auth.types";
import { createSessionCookie } from "@/shared/utils/http";

/**
 * AuthService handles host registration, login and session management.
 */
export const authService = {
  /** Register a new host account */
  async registerHost(input: RegisterHostInput) {
    const { email, password, fullName, username, timeZone } = input;
    // Ensure email and username are unique via repository
    const existing = await authRepository.findUserByEmail(email);
    if (existing) {
      throw new Error("Email already in use");
    }
    const existingUsername = await authRepository.findProfileByUsername(username);
    if (existingUsername) {
      throw new Error("Username already in use");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await authRepository.createHostAccount({
      email,
      passwordHash,
      fullName,
      username,
      timeZone,
    });

    // Create JWT session token (short‑lived, httpOnly cookie will be set by route)
    const token = await signJwt({ userId: user.id }, { expiresIn: "7d" });
    return { token, userId: user.id };
  },

  /** Authenticate a host and return a session token */
  async loginHost(input: LoginHostInput) {
    const { email, password } = input;
    const user = await prisma.user.findUnique({
      where: { email },
      include: { profile: true },
    });
    if (!user) throw new Error("Invalid credentials");
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new Error("Invalid credentials");
    const token = await signJwt({ userId: user.id }, { expiresIn: "7d" });
    return { token, userId: user.id };
  },

  /** Verify a session token and return the corresponding user */
  async getUserFromToken(token: string) {
    const payload = await verifyJwt(token);
    if (!payload?.userId) throw new Error("Invalid session token");
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { profile: true },
    });
    if (!user) throw new Error("User not found");
    return user;
  },
};
