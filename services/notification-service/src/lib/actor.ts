import { Request } from 'express';

export function actor(req: Request) {
  return {
    id: req.header('x-user-id') || '',
    role: req.header('x-user-role') || '',
    email: req.header('x-user-email') || '',
    name: decodeURIComponent(req.header('x-user-name') || ''),
  };
}

export function assertRole(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) {
    const error = new Error('Forbidden');
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  return current;
}
