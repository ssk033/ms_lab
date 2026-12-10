import amqp, { Channel, ConsumeMessage } from 'amqplib';
import { prisma } from './prisma';

export const EXCHANGE = 'campus360.events';
export const DLX = 'campus360.dlx';
export const QUEUE = 'payment.successful';
export const DLQ = 'payment.successful.dlq';
export const ROUTING_KEY = 'payment.successful';

let rabbitStatus: 'UP' | 'DOWN' = 'DOWN';
let connection: Awaited<ReturnType<typeof amqp.connect>> | null = null;
let reconnecting = false;

export function rabbitHealth() {
  return rabbitStatus;
}

function inr(amount: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
}

async function handlePayment(payload: { eventId?: string; studentId?: string; amount?: number; paymentId?: string; receiptNumber?: string }) {
  if (!payload.eventId || !payload.studentId) throw new Error('Payment event is missing eventId or studentId');
  const existing = await prisma.notification.findUnique({ where: { eventId: payload.eventId } });
  if (existing) {
    console.log(`Duplicate PaymentSuccessful ${payload.eventId} ignored`);
    return;
  }
  try {
    await prisma.notification.create({
      data: {
        eventId: payload.eventId,
        recipientId: payload.studentId,
        title: 'Payment successful',
        message: `Payment of ${inr(Number(payload.amount || 0))} was received${payload.receiptNumber ? `. Receipt ${payload.receiptNumber}` : ''}.`,
        type: 'PAYMENT',
        metadata: payload,
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return;
    throw error;
  }
}

async function onMessage(channel: Channel, message: ConsumeMessage | null) {
  if (!message) return;
  try {
    const payload = JSON.parse(message.content.toString());
    await handlePayment(payload);
    channel.ack(message);
    console.log(`Consumed PaymentSuccessful ${payload.eventId}`);
  } catch (error) {
    console.error('Failed to process PaymentSuccessful', error);
    const retry = Number(message.properties.headers?.['x-retry'] || 0);
    if (retry >= 5) {
      channel.publish(DLX, ROUTING_KEY, message.content, { persistent: true, headers: { ...(message.properties.headers || {}), 'x-retry': retry } });
      channel.ack(message);
      console.error(`Moved PaymentSuccessful to dead-letter queue after ${retry} retries`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * (retry + 1)));
    channel.publish(EXCHANGE, ROUTING_KEY, message.content, {
      persistent: true,
      contentType: 'application/json',
      headers: { ...(message.properties.headers || {}), 'x-retry': retry + 1 },
    });
    channel.ack(message);
  }
}

export async function startConsumer() {
  const url = process.env.RABBITMQ_URL;
  if (!url) throw new Error('RABBITMQ_URL is not configured');
  connection = await amqp.connect(url);
  connection.on('close', () => {
    rabbitStatus = 'DOWN';
    connection = null;
    if (reconnecting) return;
    reconnecting = true;
    console.warn('RabbitMQ connection closed. Reconnecting in 5s');
    setTimeout(() => {
      connectWithRetry()
        .catch((error) => console.error('RabbitMQ reconnect failed', error))
        .finally(() => {
          reconnecting = false;
        });
    }, 5000);
  });
  connection.on('error', (error) => {
    rabbitStatus = 'DOWN';
    console.error('RabbitMQ connection error', error);
  });
  const channel = await connection.createChannel();
  await channel.assertExchange(DLX, 'topic', { durable: true });
  await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
  await channel.assertQueue(DLQ, { durable: true });
  await channel.bindQueue(DLQ, DLX, ROUTING_KEY);
  await channel.assertQueue(QUEUE, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': DLX,
      'x-dead-letter-routing-key': ROUTING_KEY,
    },
  });
  await channel.bindQueue(QUEUE, EXCHANGE, ROUTING_KEY);
  await channel.prefetch(1);
  await channel.consume(QUEUE, (message) => {
    void onMessage(channel, message);
  });
  rabbitStatus = 'UP';
  console.log('Notification service is consuming payment.successful');
}

export async function connectWithRetry() {
  for (;;) {
    try {
      await startConsumer();
      return;
    } catch (error) {
      rabbitStatus = 'DOWN';
      console.error(`RabbitMQ unavailable, retrying in 5s. ${(error as Error).message}`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}
