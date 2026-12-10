import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[0-9]/, 'Password must include a number')
  .regex(/[^A-Za-z0-9]/, 'Password must include a special character');

const registerSchema = z.object({
  id: z.string().min(3).optional(),
  email: z.string().email(),
  password: passwordSchema,
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  role: z.enum(['ADMIN', 'FACULTY', 'STUDENT']).optional(),
  department: z.string().optional(),
  designation: z.string().optional(),
  cabin: z.string().optional(),
});

const updateSchema = z.object({
  email: z.string().email().optional(),
  password: passwordSchema.optional(),
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  phone: z.string().optional().nullable(),
  department: z.string().optional().nullable(),
  designation: z.string().optional().nullable(),
  cabin: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  role: z.enum(['ADMIN', 'FACULTY', 'STUDENT']).optional(),
});

function publicUser(user: {
  id: string;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  phone: string | null;
  department: string | null;
  designation: string | null;
  cabin: string | null;
  isActive: boolean;
  createdAt: Date;
}) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`.trim(),
    phone: user.phone,
    department: user.department,
    designation: user.designation,
    cabin: user.cabin,
    isActive: user.isActive,
    externalId: user.id,
    createdAt: user.createdAt,
  };
}

async function nextId(role: Role) {
  const prefix = role === 'FACULTY' ? 'FAC' : role === 'ADMIN' ? 'ADM' : 'STU';
  const users = await prisma.user.findMany({ where: { role }, select: { id: true } });
  const max = users.reduce((highest, user) => {
    const value = Number(user.id.replace(prefix, ''));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

async function logActivity(userId: string | null, action: string, details?: string) {
  await prisma.activityLog.create({ data: { userId, action, details } });
}

export async function login(input: { email?: string; password?: string; rememberMe?: boolean }) {
  const email = String(input.email || '').trim().toLowerCase();
  const password = String(input.password || '');
  if (!email || !password) throw new HttpError(400, 'Email and password are required');

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new HttpError(401, 'Invalid email or password');
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) throw new HttpError(401, 'Invalid email or password');
  if (!user.isActive) throw new HttpError(403, 'Account is disabled');

  const rememberMe = Boolean(input.rememberMe);
  const expiresIn = rememberMe ? '7d' : '12h';
  const maxAgeMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: `${user.firstName} ${user.lastName}`.trim(),
    },
    process.env.JWT_SECRET || 'campus360-demo-jwt-secret',
    { expiresIn: expiresIn as jwt.SignOptions['expiresIn'], jwtid: jti }
  );

  await prisma.session.create({
    data: { userId: user.id, jti, expiresAt: new Date(Date.now() + maxAgeMs) },
  });
  await logActivity(user.id, 'LOGIN', user.email);

  return { token, maxAgeMs, user: publicUser(user) };
}

export async function register(body: unknown) {
  const data = registerSchema.parse(body);
  const role = (data.role || 'STUDENT') as Role;
  const id = data.id || (await nextId(role));
  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await prisma.user.create({
    data: {
      id,
      email: data.email.toLowerCase(),
      passwordHash,
      role,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      department: data.department,
      designation: data.designation || (role === 'STUDENT' ? 'Student' : undefined),
      cabin: data.cabin,
    },
  });
  await logActivity(user.id, 'REGISTER', user.email);
  return publicUser(user);
}

export async function logout(userId: string) {
  if (userId) {
    await prisma.session.deleteMany({ where: { userId } });
    await logActivity(userId, 'LOGOUT');
  }
  return { success: true };
}

export async function list(query: { role?: string; q?: string; page?: string; limit?: string }) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 50), 1), 100);
  const where: { role?: Role; OR?: object[]; isActive?: boolean } = {};
  if (query.role && ['ADMIN', 'FACULTY', 'STUDENT'].includes(query.role)) {
    where.role = query.role as Role;
  }
  if (query.q) {
    const q = query.q.trim();
    where.OR = [
      { firstName: { contains: q, mode: 'insensitive' } },
      { lastName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { id: { contains: q, mode: 'insensitive' } },
    ];
  }
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { id: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  return { total, page, limit, users: users.map(publicUser) };
}

export async function getById(id: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(404, 'User not found');
  return publicUser(user);
}

export async function create(body: unknown) {
  return register(body);
}

export async function update(id: string, body: unknown) {
  const data = updateSchema.parse(body);
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'User not found');
  const user = await prisma.user.update({
    where: { id },
    data: {
      email: data.email?.toLowerCase(),
      passwordHash: data.password ? await bcrypt.hash(data.password, 10) : undefined,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone === undefined ? undefined : data.phone,
      department: data.department === undefined ? undefined : data.department,
      designation: data.designation === undefined ? undefined : data.designation,
      cabin: data.cabin === undefined ? undefined : data.cabin,
      isActive: data.isActive,
      role: data.role as Role | undefined,
    },
  });
  await logActivity(id, 'PROFILE_UPDATED', user.email);
  return publicUser(user);
}

export async function remove(id: string) {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'User not found');
  await prisma.user.update({ where: { id }, data: { isActive: false } });
  await logActivity(id, 'ACCOUNT_DISABLED', existing.email);
  return { success: true };
}

export async function analytics() {
  const grouped = await prisma.user.groupBy({ by: ['role'], _count: { _all: true } });
  const counts = { ADMIN: 0, FACULTY: 0, STUDENT: 0 };
  for (const row of grouped) counts[row.role] = row._count._all;
  return { total: counts.ADMIN + counts.FACULTY + counts.STUDENT, ...counts };
}

export async function activity(limit = 30) {
  const logs = await prisma.activityLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: Math.min(limit, 100),
    include: { user: { select: { id: true, firstName: true, lastName: true, role: true, email: true } } },
  });
  return logs.map((log) => ({
    id: log.id,
    action: log.action,
    details: log.details,
    createdAt: log.createdAt,
    user: log.user
      ? {
          id: log.user.id,
          name: `${log.user.firstName} ${log.user.lastName}`.trim(),
          role: log.user.role,
          email: log.user.email,
        }
      : null,
  }));
}
