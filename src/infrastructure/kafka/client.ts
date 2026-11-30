import fs from "node:fs";
import { Kafka, logLevel, type KafkaConfig } from "kafkajs";
import { getEnv, isKafkaConfigured } from "@/config/env";
import { ConfigurationError } from "@/shared/errors/app-error";

const globalForKafka = globalThis as unknown as {
  kafkaInstance?: Kafka;
};

function resolveCaCertificates(): string[] | undefined {
  const env = getEnv();
  if (env.KAFKA_CA_CERT_PATH && fs.existsSync(env.KAFKA_CA_CERT_PATH)) {
    return [fs.readFileSync(env.KAFKA_CA_CERT_PATH, "utf8")];
  }
  if (env.KAFKA_CA_CERT) {
    return [env.KAFKA_CA_CERT.replace(/\\n/g, "\n")];
  }
  return undefined;
}

export function getKafkaClient(): Kafka {
  if (globalForKafka.kafkaInstance) {
    return globalForKafka.kafkaInstance;
  }

  if (!isKafkaConfigured()) {
    throw new ConfigurationError(
      "KAFKA_BROKERS is not configured. Set KAFKA_BROKERS, KAFKA_USERNAME, and KAFKA_PASSWORD for Aiven Kafka."
    );
  }

  const env = getEnv();
  const brokers = env.KAFKA_BROKERS.split(",")
    .map((b) => b.trim())
    .filter(Boolean);

  const ca = resolveCaCertificates();

  const config: KafkaConfig = {
    clientId: env.KAFKA_CLIENT_ID,
    brokers,
    logLevel: logLevel.WARN,
    connectionTimeout: 10_000,
    requestTimeout: 30_000,
    retry: {
      initialRetryTime: 300,
      retries: 5,
    },
    ...(env.KAFKA_SSL
      ? {
          ssl: ca
            ? { rejectUnauthorized: true, ca }
            : { rejectUnauthorized: false },
        }
      : {}),
    ...(env.KAFKA_USERNAME && env.KAFKA_PASSWORD
      ? {
          sasl: {
            mechanism: env.KAFKA_SASL_MECHANISM,
            username: env.KAFKA_USERNAME,
            password: env.KAFKA_PASSWORD,
          } as KafkaConfig["sasl"],
        }
      : {}),
  };

  globalForKafka.kafkaInstance = new Kafka(config);
  return globalForKafka.kafkaInstance;
}
