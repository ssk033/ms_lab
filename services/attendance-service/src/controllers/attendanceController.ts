import { Request, Response } from 'express';
import { actor } from '../lib/actor';
import { HttpError } from '../lib/http';
import * as attendance from '../services/attendanceService';

function requireRole(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) throw new HttpError(403, 'Forbidden');
  return current;
}

export async function internalSummary(req: Request, res: Response) {
  res.json(await attendance.summaryFor(req.params.studentId));
}

export async function mine(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT', 'ADMIN', 'FACULTY']);
  res.json(await attendance.summaryFor(current.id));
}

export async function forStudent(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT', 'FACULTY', 'ADMIN']);
  if (current.role === 'STUDENT' && current.id !== req.params.studentId) throw new HttpError(403, 'Forbidden');
  res.json(await attendance.summaryFor(req.params.studentId));
}

export async function mark(req: Request, res: Response) {
  const current = requireRole(req, ['FACULTY', 'ADMIN']);
  res.status(201).json(await attendance.markSession(req.body, current));
}

export async function sessions(req: Request, res: Response) {
  const current = requireRole(req, ['FACULTY', 'ADMIN']);
  res.json(await attendance.listSessions(current, req.query as { courseId?: string; date?: string }));
}

export async function updateRecord(req: Request, res: Response) {
  const current = requireRole(req, ['FACULTY', 'ADMIN']);
  res.json(await attendance.updateRecord(req.params.id, req.body, current.id));
}

export async function analytics(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY']);
  res.json(await attendance.analytics());
}

export async function facultySummary(req: Request, res: Response) {
  const current = requireRole(req, ['FACULTY', 'ADMIN']);
  res.json(await attendance.facultySummary(current.id));
}
