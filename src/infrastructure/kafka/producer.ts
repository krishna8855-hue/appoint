// src/infrastructure/kafka/producer.ts
import type { Producer } from 'kafkajs';
import { getKafkaClient } from '@/infrastructure/kafka/client';
import { logger } from '@/shared/logger/logger';

let producer: Producer | null = null;

function getKafkaInstance() {
  return getKafkaClient();
}

/**
 * Initialize a singleton Kafka producer. Called lazily on first publish.
 */
export async function getProducer(): Promise<Producer> {
  if (producer) return producer;
  const kafka = getKafkaInstance();
  producer = kafka.producer();
  await producer.connect();
  logger.info('Kafka producer connected');
  return producer;
}

/**
 * Publish a generic outbox event to a specific topic.
 * The caller is responsible for ensuring the payload matches the contract.
 */
export async function publishOutboxEvent(topic: string, payload: Record<string, any>) {
  const p = await getProducer();
  await p.send({
    topic,
    messages: [{ value: JSON.stringify(payload) }],
  });
  logger.info('Published outbox event', { topic, payloadId: payload.eventId ?? payload.bookingId });
}

// Graceful shutdown helper (optional)
export async function disconnectProducer() {
  if (producer) {
    await producer.disconnect();
    producer = null;
    logger.info('Kafka producer disconnected');
  }
}
