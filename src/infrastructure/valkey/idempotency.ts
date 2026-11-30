import { getValkey } from "./client";
import { ConflictError } from "@/shared/errors/app-error";
import { logger } from "@/shared/logger/logger";

const PROCESSING_TTL_SECONDS = 30;
const COMPLETED_TTL_SECONDS = 86_400; // 24 hours

export interface IdempotencyRecord<T = unknown> {
  state: "PROCESSING" | "COMPLETED";
  statusCode?: number;
  payload?: T;
}

export function idempotencyKey(scope: string, key: string): string {
  return `idempotency:${scope}:${key}`;
}

export async function claimIdempotencyKey<T>(
  scope: string,
  key: string
): Promise<{ isNew: boolean; cached?: IdempotencyRecord<T> }> {
  const client = getValkey();
  if (!client) return { isNew: true };

  const redisKey = idempotencyKey(scope, key);
  try {
    const initial: IdempotencyRecord<T> = { state: "PROCESSING" };
    const acquired = await client.set(
      redisKey,
      JSON.stringify(initial),
      "EX",
      PROCESSING_TTL_SECONDS,
      "NX"
    );

    if (acquired === "OK") {
      return { isNew: true };
    }

    const existingRaw = await client.get(redisKey);
    if (!existingRaw) {
      return { isNew: true };
    }

    const existing = JSON.parse(existingRaw) as IdempotencyRecord<T>;
    if (existing.state === "PROCESSING") {
      throw new ConflictError(
        "A booking request with this idempotency key is already being processed."
      );
    }

    return { isNew: false, cached: existing };
  } catch (err) {
    if (err instanceof ConflictError) throw err;
    logger.warn("Valkey claimIdempotencyKey failed; falling back to PostgreSQL uniqueness", {
      redisKey,
      error: err,
    });
    return { isNew: true };
  }
}

export async function completeIdempotencyKey<T>(
  scope: string,
  key: string,
  statusCode: number,
  payload: T
): Promise<void> {
  const client = getValkey();
  if (!client) return;

  const redisKey = idempotencyKey(scope, key);
  try {
    const record: IdempotencyRecord<T> = {
      state: "COMPLETED",
      statusCode,
      payload,
    };
    await client.set(redisKey, JSON.stringify(record), "EX", COMPLETED_TTL_SECONDS);
  } catch (err) {
    logger.warn("Valkey completeIdempotencyKey failed", { redisKey, error: err });
  }
}

export async function releaseIdempotencyKey(scope: string, key: string): Promise<void> {
  const client = getValkey();
  if (!client) return;

  try {
    await client.del(idempotencyKey(scope, key));
  } catch (err) {
    logger.warn("Valkey releaseIdempotencyKey failed", { scope, key, error: err });
  }
}
