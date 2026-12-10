import { Request, Response } from 'express';
import { actor } from '../lib/actor';
import { HttpError } from '../lib/http';
import * as notifications from '../services/notificationService';

function requireRole(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) throw new HttpError(403, 'Forbidden');
  return current;
}

export async function list(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await notifications.list(current.id, req.query as { limit?: string; unread?: string }));
}

export async function unreadCount(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json({ unread: await notifications.unreadCount(current.id) });
}

export async function markRead(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await notifications.markRead(current.id, req.params.id));
}

export async function readAll(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await notifications.readAll(current.id));
}

export async function announcements(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await notifications.announcements());
}

export async function upcoming(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await notifications.upcoming());
}

export async function createAnnouncement(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN']);
  res.status(201).json(await notifications.createAnnouncement(req.body, current.id));
}

export async function removeAnnouncement(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await notifications.removeAnnouncement(req.params.id));
}
