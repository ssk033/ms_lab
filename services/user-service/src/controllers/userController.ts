import { Request, Response } from 'express';
import { actor } from '../lib/actor';
import { HttpError } from '../lib/http';
import * as users from '../services/userService';

function requireActor(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) throw new HttpError(403, 'Forbidden');
  return current;
}

export async function login(req: Request, res: Response) {
  const result = await users.login(req.body || {});
  res.json(result);
}

export async function register(req: Request, res: Response) {
  const current = actor(req);
  const requestedRole = req.body?.role || 'STUDENT';
  if (requestedRole !== 'STUDENT' && current.role !== 'ADMIN') {
    throw new HttpError(403, 'Only an administrator can create this account');
  }
  const user = await users.register({ ...req.body, role: requestedRole });
  res.status(201).json(user);
}

export async function logout(req: Request, res: Response) {
  const current = actor(req);
  res.json(await users.logout(current.id));
}

export async function list(req: Request, res: Response) {
  requireActor(req, ['ADMIN', 'FACULTY']);
  if (actor(req).role === 'FACULTY' && req.query.role && req.query.role !== 'STUDENT' && req.query.role !== 'FACULTY') {
    throw new HttpError(403, 'Forbidden');
  }
  res.json(await users.list(req.query as { role?: string; q?: string; page?: string; limit?: string }));
}

export async function getById(req: Request, res: Response) {
  const current = requireActor(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  if (current.role === 'STUDENT' && current.id !== req.params.id) throw new HttpError(403, 'Forbidden');
  res.json(await users.getById(req.params.id));
}

export async function create(req: Request, res: Response) {
  requireActor(req, ['ADMIN']);
  const user = await users.create(req.body);
  res.status(201).json(user);
}

export async function update(req: Request, res: Response) {
  const current = requireActor(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  if (current.role !== 'ADMIN' && current.id !== req.params.id) throw new HttpError(403, 'Forbidden');
  if (current.role !== 'ADMIN') {
    delete req.body.role;
    delete req.body.isActive;
  }
  res.json(await users.update(req.params.id, req.body));
}

export async function remove(req: Request, res: Response) {
  requireActor(req, ['ADMIN']);
  res.json(await users.remove(req.params.id));
}

export async function analytics(req: Request, res: Response) {
  requireActor(req, ['ADMIN']);
  res.json(await users.analytics());
}

export async function activity(req: Request, res: Response) {
  requireActor(req, ['ADMIN']);
  res.json(await users.activity(Number(req.query.limit || 30)));
}
