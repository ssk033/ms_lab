import { ComplaintStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';

const include = { comments: { orderBy: { createdAt: 'asc' as const } } };

function scope(current: { id: string; role: string }) {
  return current.role === 'STUDENT' ? { studentId: current.id } : {};
}

export async function summary(current: { id: string; role: string }) {
  const where = scope(current);
  const grouped = await prisma.complaint.groupBy({ by: ['status'], where, _count: { _all: true } });
  const byStatus: Record<string, number> = { SUBMITTED: 0, UNDER_REVIEW: 0, RESOLVED: 0, REJECTED: 0 };
  for (const row of grouped) byStatus[row.status] = row._count._all;
  const total = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  const active = byStatus.SUBMITTED + byStatus.UNDER_REVIEW;
  return { total, active, byStatus };
}

export async function list(current: { id: string; role: string }, status: string, q: string) {
  const where: {
    studentId?: string;
    status?: ComplaintStatus;
    OR?: object[];
  } = scope(current);
  if (status && ['SUBMITTED', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED'].includes(status)) {
    where.status = status as ComplaintStatus;
  }
  if (q) {
    where.OR = [
      { subject: { contains: q, mode: 'insensitive' } },
      { studentName: { contains: q, mode: 'insensitive' } },
      { usn: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
    ];
  }
  return prisma.complaint.findMany({ where, include, orderBy: { createdAt: 'desc' } });
}

export async function getById(id: string, current: { id: string; role: string }) {
  const complaint = await prisma.complaint.findUnique({ where: { id }, include });
  if (!complaint) throw new HttpError(404, 'Complaint not found');
  if (current.role === 'STUDENT' && complaint.studentId !== current.id) throw new HttpError(403, 'Forbidden');
  return complaint;
}

const createSchema = z.object({
  studentName: z.string().min(2),
  usn: z.string().min(3),
  category: z.string().min(2),
  subject: z.string().min(4),
  description: z.string().min(10),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
});

export async function create(body: unknown, current: { id: string; name: string }) {
  const data = createSchema.parse(body);
  const existing = await prisma.complaint.findMany({ select: { id: true } });
  const next = existing.reduce((max, complaint) => {
    const value = Number(complaint.id.replace(/\D/g, ''));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0) + 1;
  return prisma.complaint.create({
    data: {
      id: `CMP${String(next).padStart(3, '0')}`,
      studentId: current.id,
      studentName: data.studentName || current.name,
      usn: data.usn.toUpperCase(),
      category: data.category,
      subject: data.subject,
      description: data.description,
      priority: data.priority,
    },
    include,
  });
}

const updateSchema = z.object({
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  assignedTo: z.string().nullable().optional(),
  assigneeName: z.string().nullable().optional(),
});

export async function update(id: string, body: unknown, current: { role: string }) {
  if (!['ADMIN', 'FACULTY'].includes(current.role)) throw new HttpError(403, 'Forbidden');
  const data = updateSchema.parse(body);
  const existing = await prisma.complaint.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Complaint not found');
  if (current.role === 'FACULTY' && data.assignedTo && data.assignedTo !== undefined && existing.assignedTo && existing.assignedTo !== data.assignedTo) {
    // Faculty may update status. Assignment changes are allowed for the lab workflow.
  }
  return prisma.complaint.update({ where: { id }, data, include });
}

const commentSchema = z.object({ message: z.string().min(2) });

export async function comment(id: string, body: unknown, current: { id: string; role: string; name: string }) {
  const data = commentSchema.parse(body);
  const complaint = await getById(id, current);
  return prisma.complaintComment.create({
    data: {
      id: `CMT${Date.now().toString().slice(-8)}`,
      complaintId: complaint.id,
      authorId: current.id,
      authorName: current.name || current.id,
      authorRole: current.role,
      message: data.message,
    },
  });
}
