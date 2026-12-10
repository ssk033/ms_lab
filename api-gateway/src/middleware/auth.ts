import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';

export type AuthUser = { id: string; email: string; role: string; name: string };

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const PUBLIC_PATHS = new Set(['/api/auth/login', '/api/auth/register', '/api/health', '/health', '/health/live', '/health/ready']);

export function readCookie(header: string | undefined, name: string) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const pathname = req.originalUrl.split('?')[0];
  if (PUBLIC_PATHS.has(pathname) || PUBLIC_PATHS.has(req.path)) return next();
  const bearer = req.header('authorization');
  const token = readCookie(req.header('cookie'), 'token') || (bearer?.startsWith('Bearer ') ? bearer.slice(7) : null);
  if (!token) return res.status(401).json({ message: 'Unauthorized' });
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub: string; email: string; role: string; name: string };
    req.user = { id: payload.sub, email: payload.email, role: payload.role, name: payload.name };
    return next();
  } catch (error) {
    const expired = error instanceof jwt.TokenExpiredError;
    return res.status(401).json({ message: expired ? 'Session expired' : 'Invalid token' });
  }
}

export function allow(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    return next();
  };
}
