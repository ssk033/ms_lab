import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/http';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ message: err.errors[0]?.message || 'Validation failed', errors: err.errors });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }
  const known = err as { code?: string; status?: number; message?: string };
  if (known.code === 'P2002') {
    return res.status(409).json({ message: 'A record with this value already exists' });
  }
  if (known.status && known.message) {
    return res.status(known.status).json({ message: known.message });
  }
  console.error(err);
  return res.status(500).json({ message: 'Internal server error' });
}
