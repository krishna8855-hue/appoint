import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required for Aiven PostgreSQL"),
  VALKEY_URL: z.string().optional().default(""),
  KAFKA_BROKERS: z.string().optional().default(""),
  KAFKA_USERNAME: z.string().optional().default(""),
  KAFKA_PASSWORD: z.string().optional().default(""),
  KAFKA_CLIENT_ID: z.string().min(1).default("schedula"),
  KAFKA_SSL: z
    .enum(["true", "false"])
    .optional()
    .default("true")
    .transform((v) => v === "true"),
  KAFKA_SASL_MECHANISM: z
    .enum(["scram-sha-256", "scram-sha-512", "plain"])
    .optional()
    .default("scram-sha-256"),
  KAFKA_CA_CERT_PATH: z.string().optional().default(""),
  KAFKA_CA_CERT: z.string().optional().default(""),
  SESSION_SECRET: z
    .string()
    .min(16, "SESSION_SECRET must be at least 16 characters")
    .default("dev-only-change-me-schedula-session-secret-32chars"),
  NEXT_PUBLIC_APP_URL: z.string().url().optional().default("http://localhost:3000"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("Schedula <no-reply@schedula.app>"),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL ?? "",
    VALKEY_URL: process.env.VALKEY_URL,
    KAFKA_BROKERS: process.env.KAFKA_BROKERS,
    KAFKA_USERNAME: process.env.KAFKA_USERNAME,
    KAFKA_PASSWORD: process.env.KAFKA_PASSWORD,
    KAFKA_CLIENT_ID: process.env.KAFKA_CLIENT_ID,
    KAFKA_SSL: process.env.KAFKA_SSL,
    KAFKA_SASL_MECHANISM: process.env.KAFKA_SASL_MECHANISM,
    KAFKA_CA_CERT_PATH: process.env.KAFKA_CA_CERT_PATH,
    KAFKA_CA_CERT: process.env.KAFKA_CA_CERT,
    SESSION_SECRET: process.env.SESSION_SECRET || undefined,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT || undefined,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASSWORD: process.env.SMTP_PASSWORD,
    SMTP_FROM: process.env.SMTP_FROM || undefined,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function isValkeyConfigured(): boolean {
  const url = process.env.VALKEY_URL?.trim();
  return Boolean(url && !url.includes("YOUR_VALKEY_HOST"));
}

export function isKafkaConfigured(): boolean {
  const brokers = process.env.KAFKA_BROKERS?.trim();
  return Boolean(brokers && !brokers.includes("YOUR_KAFKA_HOST"));
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASSWORD?.trim()
  );
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
