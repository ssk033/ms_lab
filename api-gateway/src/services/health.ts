import { Request, Response } from 'express';
import { config } from '../config';

export type ServiceHealth = {
  key: string;
  name: string;
  status: 'UP' | 'DOWN' | 'DEGRADED';
  latencyMs: number | null;
  checkedAt: string;
  details: string;
  endpoint: string;
  extra?: Record<string, unknown>;
};

async function probe(url: string): Promise<{ ok: boolean; status: number; body: Record<string, unknown> | null; latencyMs: number }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.healthTimeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const text = await response.text();
    let body: Record<string, unknown> | null = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { ok: response.ok, status: response.status, body, latencyMs: Date.now() - started };
  } catch (error) {
    return { ok: false, status: 0, body: { message: (error as Error).name === 'AbortError' ? 'Health check timed out' : (error as Error).message }, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

function interpret(result: { ok: boolean; body: Record<string, unknown> | null }): 'UP' | 'DOWN' | 'DEGRADED' {
  const reported = String(result.body?.status || '');
  if (reported === 'DEGRADED') return 'DEGRADED';
  if (result.ok && (reported === 'UP' || reported === '')) return 'UP';
  return 'DOWN';
}

async function rabbitHealth(): Promise<ServiceHealth> {
  const checkedAt = new Date().toISOString();
  const started = Date.now();
  const auth = Buffer.from(`${config.rabbit.user}:${config.rabbit.password}`).toString('base64');
  const headers = { Authorization: `Basic ${auth}` };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.healthTimeoutMs);
  try {
    const alive = await fetch(`${config.rabbit.managementUrl}/api/aliveness-test/%2F`, { headers, signal: controller.signal });
    let messages: number | null = null;
    let consumers: number | null = null;
    if (alive.ok) {
      const queueResponse = await fetch(`${config.rabbit.managementUrl}/api/queues/%2F/payment.successful`, { headers });
      if (queueResponse.ok) {
        const queue = await queueResponse.json() as { messages?: number; consumers?: number };
        messages = queue.messages ?? 0;
        consumers = queue.consumers ?? 0;
      }
    }
    return {
      key: 'rabbitmq',
      name: 'RabbitMQ',
      status: alive.ok ? 'UP' : 'DOWN',
      latencyMs: Date.now() - started,
      checkedAt,
      details: alive.ok ? 'Broker is accepting connections' : 'Management aliveness check failed',
      endpoint: '/api/aliveness-test/%2F',
      extra: { queue: 'payment.successful', messages, consumers },
    };
  } catch (error) {
    return {
      key: 'rabbitmq',
      name: 'RabbitMQ',
      status: 'DOWN',
      latencyMs: Date.now() - started,
      checkedAt,
      details: (error as Error).name === 'AbortError' ? 'Health check timed out' : (error as Error).message,
      endpoint: config.rabbit.managementUrl,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function systemHealth(_req: Request, res: Response) {
  const targets = [
    { key: 'user-service', name: 'User Service', url: config.urls.user },
    { key: 'student-service', name: 'Student Service', url: config.urls.student },
    { key: 'attendance-service', name: 'Attendance Service', url: config.urls.attendance },
    { key: 'course-service', name: 'Course Service', url: config.urls.course },
    { key: 'fee-service', name: 'Fee Service', url: config.urls.fee },
    { key: 'notification-service', name: 'Notification Service', url: config.urls.notification },
    { key: 'complaint-service', name: 'Complaint Service', url: config.urls.complaint },
  ];
  const checkedAt = new Date().toISOString();
  const probes = await Promise.all(targets.map(async (target) => {
    const result = await probe(`${target.url}/health`);
    const status = interpret(result);
    return {
      key: target.key,
      name: target.name,
      status,
      latencyMs: result.latencyMs,
      checkedAt,
      details: status === 'UP' ? 'Health endpoint responded' : String(result.body?.message || result.body?.database || 'Service did not respond'),
      endpoint: '/health',
      extra: result.body || undefined,
    } satisfies ServiceHealth;
  }));
  const rabbit = await rabbitHealth();
  const services: ServiceHealth[] = [
    {
      key: 'api-gateway',
      name: 'API Gateway',
      status: 'UP',
      latencyMs: 0,
      checkedAt,
      details: 'Gateway is serving this health report',
      endpoint: '/api/health',
    },
    ...probes,
    rabbit,
  ];
  res.json({
    checkedAt,
    attendanceAvailable: services.find((service) => service.key === 'attendance-service')?.status === 'UP',
    services,
  });
}
