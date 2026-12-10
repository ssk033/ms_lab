import { Request, Response } from 'express';
import { actor } from '../lib/actor';
import { HttpError } from '../lib/http';
import * as courses from '../services/courseService';

function requireRole(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) throw new HttpError(403, 'Forbidden');
  return current;
}

export async function list(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await courses.list(String(req.query.q || '')));
}

export async function mine(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await courses.mine(current));
}

export async function getById(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY', 'STUDENT']);
  res.json(await courses.getById(req.params.id));
}

export async function create(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.status(201).json(await courses.create(req.body));
}

export async function update(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await courses.update(req.params.id, req.body));
}

export async function remove(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await courses.remove(req.params.id));
}

export async function students(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY']);
  res.json(await courses.students(req.params.id, String(req.query.section || '')));
}

export async function assign(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.status(201).json(await courses.assign(req.params.id, req.body));
}

export async function myTimetable(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT', 'FACULTY', 'ADMIN']);
  res.json(await courses.timetableFor(current));
}

export async function timetable(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY']);
  res.json(await courses.allTimetable(req.query as { section?: string; semester?: string; facultyId?: string }));
}

export async function createTimetable(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.status(201).json(await courses.createTimetable(req.body));
}

export async function deleteTimetable(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await courses.deleteTimetable(req.params.id));
}

export async function enroll(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.status(201).json(await courses.enroll(req.body));
}

export async function unenroll(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await courses.unenroll(String(req.query.studentId || ''), String(req.query.courseId || '')));
}

export async function analytics(req: Request, res: Response) {
  requireRole(req, ['ADMIN', 'FACULTY']);
  res.json(await courses.analytics());
}

export async function facultySummary(req: Request, res: Response) {
  const current = requireRole(req, ['FACULTY', 'ADMIN']);
  res.json(await courses.facultySummary(current.id));
}
