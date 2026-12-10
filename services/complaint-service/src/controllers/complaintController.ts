import { Request, Response } from 'express';
import { actor } from '../lib/actor';
import { HttpError } from '../lib/http';
import * as complaints from '../services/complaintService';

function requireRole(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) throw new HttpError(403, 'Forbidden');
  return current;
}

export async function summary(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await complaints.summary(current));
}

export async function list(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await complaints.list(current, String(req.query.status || ''), String(req.query.q || '')));
}

export async function getById(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await complaints.getById(req.params.id, current));
}

export async function create(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT']);
  res.status(201).json(await complaints.create(req.body, current));
}

export async function update(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY']);
  res.json(await complaints.update(req.params.id, req.body, current));
}

export async function comment(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.status(201).json(await complaints.comment(req.params.id, req.body, current));
}
