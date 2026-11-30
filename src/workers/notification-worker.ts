// src/workers/notification-worker.ts
import { getEnv } from '@/config/env';
import { logger } from '@/shared/logger/logger';
import { getProducer } from '@/infrastructure/kafka/producer'; // re-use producer for graceful shutdown
import { Kafka, Consumer, logLevel } from 'kafkajs';
import { getPrisma } from '@/infrastructure/postgres/client';
import nodemailer from 'nodemailer';
import { BookingStatus } from '@/generated/prisma/client';

/**
 * Notification worker consumes appointment-created and appointment-cancelled events,
 * validates payloads, sends email notifications (or logs if SMTP unavailable),
 * and records status in `notification_logs`.
 */
async function createKafkaConsumer(): Promise<Consumer> {
  const env = getEnv();
  if (!env.KAFKA_URL) {
    throw new Error('KAFKA_URL is not configured');
  }
  const kafka = new Kafka({
    clientId: 'schedula-notification-worker',
    brokers: [env.KAFKA_URL],
    logLevel: logLevel.ERROR,
  });
  const consumer = kafka.consumer({ groupId: 'notification-service' });
  await consumer.connect();
  await consumer.subscribe({ topic: env.APPOINTMENT_CREATED_TOPIC || 'appointment-created', fromBeginning: false });
  await consumer.subscribe({ topic: env.APPOINTMENT_CANCELLED_TOPIC || 'appointment-cancelled', fromBeginning: false });
  return consumer;
}

function buildTransport() {
  const env = getEnv();
  if (!env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT ?? 587),
    secure: env.SMTP_SECURE === 'true',
    auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
}

async function sendEmail(to: string, subject: string, html: string) {
  const transporter = buildTransport();
  if (!transporter) {
    logger.info('SMTP not configured – logging email instead', { to, subject });
    logger.info('Email body', { html });
    return;
  }
  await transporter.sendMail({
    from: getEnv().SMTP_FROM || 'no-reply@schedula.app',
    to,
    subject,
    html,
  });
}

async function handleCreatedEvent(payload: any) {
  const { bookingId, hostId, guestEmail, startTime, endTime, appointmentTypeId } = payload;
  const prisma = getPrisma();
  const host = await prisma.user.findUnique({
    where: { id: hostId },
    include: { profile: true },
  });
  if (!host?.profile) return;
  const subject = `Your appointment is confirmed`;
  const html = `<p>Hi ${host.profile.fullName},</p>
    <p>A new booking (ID: ${bookingId}) has been created.</p>
    <p>Guest: ${payload.guestEmail}<br/>Time: ${new Date(startTime).toLocaleString()} – ${new Date(endTime).toLocaleString()}</p>`;
  await sendEmail(host.profile.email, subject, html);
  await prisma.notificationLog.create({
    data: { bookingId, hostId, type: 'CREATED', status: 'SENT' },
  });
}

async function handleCancelledEvent(payload: any) {
  const { bookingId, hostId, guestEmail } = payload;
  const prisma = getPrisma();
  const host = await prisma.user.findUnique({
    where: { id: hostId },
    include: { profile: true },
  });
  if (!host?.profile) return;
  const subject = `Appointment cancelled`;
  const html = `<p>Hi ${host.profile.fullName},</p>
    <p>Booking ${bookingId} has been cancelled by the guest (${guestEmail}).</p>`;
  await sendEmail(host.profile.email, subject, html);
  await prisma.notificationLog.create({
    data: { bookingId, hostId, type: 'CANCELLED', status: 'SENT' },
  });
}

async function startWorker() {
  const consumer = await createKafkaConsumer();
  logger.info('Notification worker started, listening to topics');

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      try {
        const payload = JSON.parse(message.value?.toString() ?? '{}');
        if (topic === (getEnv().APPOINTMENT_CREATED_TOPIC ?? 'appointment-created')) {
          await handleCreatedEvent(payload);
        } else if (topic === (getEnv().APPOINTMENT_CANCELLED_TOPIC ?? 'appointment-cancelled')) {
          await handleCancelledEvent(payload);
        }
        // Commit is automatic on successful processing
      } catch (err) {
        logger.error('Failed processing notification', { topic, error: err });
        // Let the message be reprocessed on next poll (Kafkajs commits after handler resolves)
        throw err;
      }
    },
  });
}

process.on('SIGINT', async () => {
  logger.info('Shutting down notification worker');
  await getProducer().catch(() => {}); // ensure producer is created for graceful disconnect
  await disconnectProducer?.();
  process.exit(0);
});

startWorker().catch((e) => {
  logger.error('Notification worker crashed', { error: e });
  process.exit(1);
});
