import amqp, { ConfirmChannel } from 'amqplib';

export const EXCHANGE = 'campus360.events';
export const DLX = 'campus360.dlx';
export const QUEUE = 'payment.successful';
export const DLQ = 'payment.successful.dlq';
export const ROUTING_KEY = 'payment.successful';

let connection: Awaited<ReturnType<typeof amqp.connect>> | null = null;
let channel: ConfirmChannel | null = null;

export async function getChannel() {
  if (channel) return channel;
  const url = process.env.RABBITMQ_URL;
  if (!url) throw new Error('RABBITMQ_URL is not configured');
  connection = await amqp.connect(url);
  connection.on('close', () => {
    channel = null;
    connection = null;
  });
  connection.on('error', () => {
    channel = null;
    connection = null;
  });
  channel = await connection.createConfirmChannel();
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
  return channel;
}

export async function publishPersistent(payload: { eventId: string }) {
  const active = await getChannel();
  const body = Buffer.from(JSON.stringify(payload));
  await new Promise<void>((resolve, reject) => {
    active.publish(
      EXCHANGE,
      ROUTING_KEY,
      body,
      { persistent: true, contentType: 'application/json', messageId: payload.eventId },
      (error) => (error ? reject(error) : resolve())
    );
  });
}

export async function closeRabbit() {
  await channel?.close().catch(() => undefined);
  await connection?.close().catch(() => undefined);
  channel = null;
  connection = null;
}
