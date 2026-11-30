import Redis from "ioredis";
import { isValkeyConfigured } from "@/config/env";
import { logger } from "@/shared/logger/logger";

const globalForValkey = globalThis as unknown as {
  valkeyClient?: Redis;
  valkeyWarningLogged?: boolean;
};

function createValkeyClient(): Redis {
  const url = process.env.VALKEY_URL!.trim();
  const isTls = url.startsWith("rediss://");

  const client = new Redis(url, {
    maxRetriesPerRequest: 2,
    connectTimeout: 5_000,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      if (times > 5) return null;
      return Math.min(times * 250, 2_000);
    },
    ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
  });

  client.on("error", (err) => {
    logger.warn("Valkey connection error", { error: err });
  });

  client.on("connect", () => {
    logger.info("Connected to Aiven Valkey");
  });

  return client;
}

export function getValkey(): Redis | null {
  if (!isValkeyConfigured()) {
    if (!globalForValkey.valkeyWarningLogged) {
      logger.warn("VALKEY_URL not configured; Valkey caching, locks, and rate limits are bypassed");
      globalForValkey.valkeyWarningLogged = true;
    }
    return null;
  }

  if (!globalForValkey.valkeyClient) {
    globalForValkey.valkeyClient = createValkeyClient();
  }

  return globalForValkey.valkeyClient;
}

export async function disconnectValkey(): Promise<void> {
  if (globalForValkey.valkeyClient) {
    await globalForValkey.valkeyClient.quit();
    globalForValkey.valkeyClient = undefined;
  }
}
