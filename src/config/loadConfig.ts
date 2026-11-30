import { z } from 'zod';

// Define the shape of all required environment variables
const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  VALKEY_URL: z.string().url(),
  KAFKA_BROKERS: z.string().nonempty(),
  KAFKA_USERNAME: z.string().nonempty(),
  KAFKA_PASSWORD: z.string().nonempty(),
  KAFKA_CLIENT_ID: z.string().nonempty().default('schedula'),
  KAFKA_SSL: z.preprocess((val) => {
    if (typeof val === 'string') return val === 'true' || val === '1';
    return !!val;
  }, z.boolean()),
  SESSION_SECRET: z.string().min(32),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.preprocess((val) => Number(val), z.number().int().positive().optional()),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().email().optional(),
});

// Parse and validate process.env at import time. Throws if any required var is missing/invalid.
export const config = envSchema.parse(process.env);
