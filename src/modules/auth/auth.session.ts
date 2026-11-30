import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { getEnv } from "@/config/env";
import { UnauthorizedError } from "@/shared/errors/app-error";
import { authRepository } from "./auth.repository";
import type { AuthSessionPayload } from "./auth.types";

export const SESSION_COOKIE_NAME = "schedula_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecretKey(): Uint8Array {
  const env = getEnv();
  return new TextEncoder().encode(env.SESSION_SECRET);
}

export async function signSessionToken(payload: AuthSessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    username: payload.username,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<AuthSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.username !== "string") {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      username: payload.username,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(payload: AuthSessionPayload): Promise<void> {
  const token = await signSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionPayload(): Promise<AuthSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getCurrentHost() {
  const session = await getSessionPayload();
  if (!session) return null;

  const user = await authRepository.findUserWithProfileById(session.userId);
  if (!user || !user.profile) return null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.profile.fullName,
    username: user.profile.username,
    profileImage: user.profile.profileImage,
    bio: user.profile.bio,
    timeZone: user.profile.timeZone,
    bufferMinutes: user.profile.bufferMinutes,
    minNoticeMinutes: user.profile.minNoticeMinutes,
    maxAdvanceDays: user.profile.maxAdvanceDays,
  };
}

export async function requireHostSession() {
  const host = await getCurrentHost();
  if (!host) {
    throw new UnauthorizedError("Please log in to continue.");
  }
  return host;
}
