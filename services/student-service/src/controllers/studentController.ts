import { Request, Response } from 'express';
import { actor } from '../lib/actor';
import { HttpError } from '../lib/http';
import * as students from '../services/studentService';

function requireRole(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) throw new HttpError(403, 'Forbidden');
  return current;
}

export async function departments(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await students.listDepartments());
}

export async function me(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT', 'ADMIN', 'FACULTY']);
  res.json(await students.getById(current.role === 'STUDENT' ? current.id : current.id));
}

export async function dashboard(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT']);
  res.json(await students.dashboard(current.id));
}

export async function list(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY']);
  res.json(await students.list(req.query as { q?: string; department?: string; semester?: string }));
}

export async function getById(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  if (current.role === 'STUDENT' && current.id !== req.params.id) throw new HttpError(403, 'Forbidden');
  res.json(await students.getById(req.params.id));
}

export async function create(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.status(201).json(await students.create(req.body));
}

export async function update(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'STUDENT']);
  if (current.role === 'STUDENT' && current.id !== req.params.id) throw new HttpError(403, 'Forbidden');
  res.json(await students.update(req.params.id, req.body, current.role === 'ADMIN'));
}

export async function enroll(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.status(201).json(await students.enroll(req.body));
}

export async function unenroll(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await students.unenroll(String(req.query.studentId || ''), String(req.query.courseId || '')));
}

export async function analytics(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY']);
  res.json(await students.analytics());
}
