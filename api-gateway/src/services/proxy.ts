import { Request, Response } from 'express';
import { config } from '../config';
import { HttpError } from '../lib/http';

export function userHeaders(req: Request, overrides?: Record<string, string>) {
  return {
    'content-type': 'application/json',
    'x-internal-key': config.internalKey,
    'x-user-id': req.user?.id || '',
    'x-user-role': req.user?.role || '',
    'x-user-email': req.user?.email || '',
    'x-user-name': encodeURIComponent(req.user?.name || ''),
    ...overrides,
  };
}

function queryOf(req: Request) {
  const index = req.originalUrl.indexOf('?');
  return index >= 0 ? req.originalUrl.slice(index) : '';
}

export async function forward(req: Request, res: Response, base: string, path: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.upstreamTimeoutMs);
  try {
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const response = await fetch(`${base}${path}${queryOf(req)}`, {
      method: req.method,
      headers: userHeaders(req),
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      signal: controller.signal,
    });
    const text = await response.text();
    res.status(response.status);
    res.type(response.headers.get('content-type') || 'application/json');
    res.send(text);
  } catch (error) {
    const aborted = (error as Error).name === 'AbortError';
    res.status(aborted ? 504 : 503).json({
      message: aborted ? 'Upstream service timeout' : 'Service temporarily unavailable',
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function call<T>(base: string, method: string, path: string, body: unknown, req: Request, overrides?: Record<string, string>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.upstreamTimeoutMs);
  try {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: userHeaders(req, overrides),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) throw new HttpError(response.status, data?.message || 'Upstream request failed', data);
    return data as T;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const aborted = (error as Error).name === 'AbortError';
    throw new HttpError(aborted ? 504 : 503, aborted ? 'Upstream service timeout' : 'Service temporarily unavailable');
  } finally {
    clearTimeout(timer);
  }
}
