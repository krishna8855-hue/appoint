import crypto from "node:crypto";
import { getValkey } from "./client";
import { logger } from "@/shared/logger/logger";

const DEFAULT_LOCK_TTL_MS = 15_000;

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export function slotLockKey(hostId: string, date: string, time: string): string {
  return `lock:host${hostId}:${date}:${time}`;
}

export interface AcquiredSlotLock {
  key: string;
  token: string;
  acquired: boolean;
  enforcedByValkey: boolean;
}

/**
 * Attempts to acquire a short-lived atomic Valkey lock (`SET key token PX ttl NX`)
 * to minimize simultaneous booking conflicts before hitting PostgreSQL.
 */
export async function acquireSlotLock(
  hostId: string,
  date: string,
  time: string,
  ttlMs = DEFAULT_LOCK_TTL_MS
): Promise<AcquiredSlotLock> {
  const key = slotLockKey(hostId, date, time);
  const token = crypto.randomUUID();
  const client = getValkey();

  if (!client) {
    return { key, token, acquired: true, enforcedByValkey: false };
  }

  try {
    const result = await client.set(key, token, "PX", ttlMs, "NX");
    return {
      key,
      token,
      acquired: result === "OK",
      enforcedByValkey: true,
    };
  } catch (err) {
    logger.warn("Valkey acquireSlotLock failed; relying on PostgreSQL transaction", {
      key,
      error: err,
    });
    return { key, token, acquired: true, enforcedByValkey: false };
  }
}

export async function releaseSlotLock(lock: AcquiredSlotLock): Promise<void> {
  if (!lock.enforcedByValkey || !lock.acquired) return;
  const client = getValkey();
  if (!client) return;

  try {
    await client.eval(RELEASE_LOCK_LUA, 1, lock.key, lock.token);
  } catch (err) {
    logger.warn("Valkey releaseSlotLock failed", { key: lock.key, error: err });
  }
}
