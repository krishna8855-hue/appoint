import fs from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { ConfigurationError } from "@/shared/errors/app-error";

export type DbClient = PrismaClient;
export type DbTransactionClient = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

function buildPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString || connectionString.includes("YOUR_PG_HOST")) {
    throw new ConfigurationError(
      "DATABASE_URL is missing or uses placeholder values. Configure your Aiven PostgreSQL connection string in .env."
    );
  }

  const caPath = process.env.DATABASE_CA_CERT_PATH?.trim();
  const caInline = process.env.DATABASE_CA_CERT?.trim();
  const needsSsl =
    connectionString.includes("sslmode=require") ||
    connectionString.includes("ssl=true") ||
    connectionString.includes("aivencloud.com");

  let ssl: false | { rejectUnauthorized: boolean; ca?: string } = false;
  if (caPath && fs.existsSync(caPath)) {
    ssl = { rejectUnauthorized: true, ca: fs.readFileSync(caPath, "utf8") };
  } else if (caInline) {
    ssl = { rejectUnauthorized: true, ca: caInline.replace(/\\n/g, "\n") };
  } else if (needsSsl) {
    // Allow Aiven PostgreSQL TLS when CA cert file is not separately mounted
    ssl = { rejectUnauthorized: false };
  }

  // Remove sslmode from connectionString when explicit ssl object is supplied so pg does not override it
  let normalizedUrl = connectionString;
  if (ssl) {
    try {
      const parsed = new URL(connectionString);
      parsed.searchParams.delete("sslmode");
      normalizedUrl = parsed.toString();
    } catch {
      normalizedUrl = connectionString;
    }
  }

  return new Pool({
    connectionString: normalizedUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ...(ssl ? { ssl } : {}),
  });
}

export function getPgPool(): Pool {
  if (!globalForPrisma.pgPool) {
    globalForPrisma.pgPool = buildPool();
  }
  return globalForPrisma.pgPool;
}

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const adapter = new PrismaPg(getPgPool());
    globalForPrisma.prisma = new PrismaClient({
      adapter,
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return globalForPrisma.prisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.prisma) {
    await globalForPrisma.prisma.$disconnect();
    globalForPrisma.prisma = undefined;
  }
  if (globalForPrisma.pgPool) {
    await globalForPrisma.pgPool.end();
    globalForPrisma.pgPool = undefined;
  }
}
