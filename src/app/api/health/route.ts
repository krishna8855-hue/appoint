import { NextResponse } from "next/server";
import { isKafkaConfigured, isSmtpConfigured, isValkeyConfigured } from "@/config/env";
import { getPrisma } from "@/infrastructure/postgres/client";
import { getValkey } from "@/infrastructure/valkey/client";

export async function GET() {
  const status: {
    postgres: "connected" | "error" | "unconfigured";
    valkey: "connected" | "error" | "unconfigured";
    kafka: "configured" | "unconfigured";
    smtp: "configured" | "dev_logger";
    error?: string;
  } = {
    postgres: "unconfigured",
    valkey: isValkeyConfigured() ? "error" : "unconfigured",
    kafka: isKafkaConfigured() ? "configured" : "unconfigured",
    smtp: isSmtpConfigured() ? "configured" : "dev_logger",
  };

  try {
    const prisma = getPrisma();
    await prisma.$queryRaw`SELECT 1`;
    status.postgres = "connected";
  } catch (err) {
    status.postgres = "error";
    status.error = err instanceof Error ? err.message : String(err);
  }

  const valkey = getValkey();
  if (valkey) {
    try {
      await valkey.ping();
      status.valkey = "connected";
    } catch {
      status.valkey = "error";
    }
  }

  const healthy = status.postgres === "connected";
  return NextResponse.json({ ok: healthy, services: status }, { status: healthy ? 200 : 503 });
}
