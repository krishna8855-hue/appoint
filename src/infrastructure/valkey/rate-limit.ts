import { getValkey } from "./client";
import { RateLimitError } from "@/shared/errors/app-error";
import { logger } from "@/shared/logger/logger";

export interface RateLimitOptions {
  bucket: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
}

export async function checkRateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const client = getValkey();
  if (!client) {
    return {
      allowed: true,
      remaining: options.limit,
      resetSeconds: options.windowSeconds,
    };
  }

  const key = `ratelimit:${options.bucket}:${options.identifier}`;

  try {
    const count = await client.incr(key);
    if (count === 1) {
      await client.expire(key, options.windowSeconds);
    }
    const ttl = await client.ttl(key);
    const resetSeconds = ttl > 0 ? ttl : options.windowSeconds;
    const remaining = Math.max(0, options.limit - count);

    return {
      allowed: count <= options.limit,
      remaining,
      resetSeconds,
    };
  } catch (err) {
    logger.warn("Valkey rate limit check failed; allowing request", { key, error: err });
    return {
      allowed: true,
      remaining: options.limit,
      resetSeconds: options.windowSeconds,
    };
  }
}

export async function enforceRateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const result = await checkRateLimit(options);
  if (!result.allowed) {
    throw new RateLimitError(
      "Too many requests. Please wait a moment and try again.",
      result.resetSeconds
    );
  }
  return result;
}
