import { NextFunction, Request, Response } from 'express';

export function requireInternal(req: Request, res: Response, next: NextFunction) {
  const key = req.header('x-internal-key');
  if (!key || key !== process.env.INTERNAL_API_KEY) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  return next();
}
