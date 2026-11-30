import { getValkey } from "./client";
import { logger } from "@/shared/logger/logger";

const AVAILABILITY_TTL_SECONDS = 300; // 5 minutes
const PROFILE_TTL_SECONDS = 300; // 5 minutes

export function availabilityCacheKey(hostId: string, date: string): string {
  return `availability:host:${hostId}:${date}`;
}

export function profileByUsernameKey(username: string): string {
  return `profile:username:${username.toLowerCase()}`;
}

export async function getCachedAvailability<T>(
  hostId: string,
  date: string,
  appointmentTypeId: string
): Promise<T | null> {
  const client = getValkey();
  if (!client) return null;

  try {
    const raw = await client.hget(availabilityCacheKey(hostId, date), appointmentTypeId);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn("Valkey getCachedAvailability failed", { hostId, date, error: err });
    return null;
  }
}

export async function setCachedAvailability<T>(
  hostId: string,
  date: string,
  appointmentTypeId: string,
  payload: T
): Promise<void> {
  const client = getValkey();
  if (!client) return;

  const key = availabilityCacheKey(hostId, date);
  try {
    await client
      .multi()
      .hset(key, appointmentTypeId, JSON.stringify(payload))
      .expire(key, AVAILABILITY_TTL_SECONDS)
      .exec();
  } catch (err) {
    logger.warn("Valkey setCachedAvailability failed", { hostId, date, error: err });
  }
}

export async function invalidateAvailabilityForDate(hostId: string, date: string): Promise<void> {
  const client = getValkey();
  if (!client) return;

  try {
    await client.del(availabilityCacheKey(hostId, date));
  } catch (err) {
    logger.warn("Valkey invalidateAvailabilityForDate failed", { hostId, date, error: err });
  }
}

export async function invalidateAllAvailabilityForHost(hostId: string): Promise<void> {
  const client = getValkey();
  if (!client) return;

  const pattern = `availability:host:${hostId}:*`;
  try {
    let cursor = "0";
    do {
      const [nextCursor, keys] = await client.scan(cursor, "MATCH", pattern, "COUNT", 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== "0");
  } catch (err) {
    logger.warn("Valkey invalidateAllAvailabilityForHost failed", { hostId, error: err });
  }
}

export async function getCachedProfile<T>(username: string): Promise<T | null> {
  const client = getValkey();
  if (!client) return null;

  try {
    const raw = await client.get(profileByUsernameKey(username));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn("Valkey getCachedProfile failed", { username, error: err });
    return null;
  }
}

export async function setCachedProfile<T>(username: string, profile: T): Promise<void> {
  const client = getValkey();
  if (!client) return;

  try {
    await client.set(
      profileByUsernameKey(username),
      JSON.stringify(profile),
      "EX",
      PROFILE_TTL_SECONDS
    );
  } catch (err) {
    logger.warn("Valkey setCachedProfile failed", { username, error: err });
  }
}

export async function invalidateCachedProfile(username: string): Promise<void> {
  const client = getValkey();
  if (!client) return;

  try {
    await client.del(profileByUsernameKey(username));
  } catch (err) {
    logger.warn("Valkey invalidateCachedProfile failed", { username, error: err });
  }
}
