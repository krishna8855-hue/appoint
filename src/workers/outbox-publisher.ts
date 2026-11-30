// src/workers/outbox-publisher.ts
import { getEnv } from '@/config/env';
import { logger } from '@/shared/logger/logger';
import { getProducer } from '@/infrastructure/kafka/producer';
import { getPrisma } from '@/infrastructure/postgres/client';
import { Prisma } from '@prisma/client';

/**
 * Simple outbox publisher that runs as a separate Node process.
 * It queries `outbox_events` for records with status 'PENDING', publishes them
 * to the appropriate Kafka topic, and marks them as 'PUBLISHED' on success.
 */
async function publishPendingEvents() {
  const prisma = getPrisma();
  const pending = await prisma.outboxEvent.findMany({
    where: { status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
  });

  if (pending.length === 0) {
    logger.info('No pending outbox events');
    return;
  }

  const producer = await getProducer();

  for (const event of pending) {
    try {
      await producer.send({
        topic: event.topic,
        messages: [{ value: event.payload }],
      });
      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: { status: 'PUBLISHED', publishedAt: new Date() },
      });
      logger.info('Outbox event published', { id: event.id, topic: event.topic });
    } catch (err) {
      logger.error('Failed to publish outbox event', { id: event.id, error: err });
      // leave status as PENDING for retry on next run
    }
  }
}

async function main() {
  const intervalMs = Number(getEnv().OUTBOX_PUBLISH_INTERVAL_MS) || 5000;
  logger.info('Outbox publisher started', { intervalMs });
  while (true) {
    try {
      await publishPendingEvents();
    } catch (e) {
      logger.error('Unexpected error in outbox publisher loop', { error: e });
    }
    await new Promise((res) => setTimeout(res, intervalMs));
  }
}

main().catch((e) => {
  logger.error('Outbox publisher crashed', { error: e });
  process.exit(1);
});
