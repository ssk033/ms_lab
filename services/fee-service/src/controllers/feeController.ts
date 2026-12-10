import { Request, Response } from 'express';
import { actor } from '../lib/actor';
import { HttpError } from '../lib/http';
import * as fees from '../services/feeService';

function requireRole(req: Request, roles: string[]) {
  const current = actor(req);
  if (!roles.includes(current.role)) throw new HttpError(403, 'Forbidden');
  return current;
}

export async function mySummary(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT']);
  res.json(await fees.summaryFor(current.id));
}

export async function mine(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT']);
  res.json(await fees.summaryFor(current.id));
}

export async function forStudent(req: Request, res: Response) {
  const current = requireRole(req, ['ADMIN', 'STUDENT']);
  if (current.role === 'STUDENT' && current.id !== req.params.studentId) throw new HttpError(403, 'Forbidden');
  res.json(await fees.summaryFor(req.params.studentId));
}

export async function all(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await fees.allFees(String(req.query.q || '')));
}

export async function pay(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT']);
  res.status(201).json(await fees.pay(current.id, req.body));
}

export async function receipt(req: Request, res: Response) {
  const current = requireRole(req, ['STUDENT', 'ADMIN']);
  res.json(await fees.receipt(req.params.id, current));
}

export async function structures(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await fees.structures());
}

export async function createStructure(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.status(201).json(await fees.createStructure(req.body));
}

export async function updateStructure(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await fees.updateStructure(req.params.id, req.body));
}

export async function analytics(req: Request, res: Response) {
  requireRole(req, ['ADMIN']);
  res.json(await fees.analytics());
}
