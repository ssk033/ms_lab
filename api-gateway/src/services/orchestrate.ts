import { Request, Response } from 'express';
import { config } from '../config';
import { HttpError } from '../lib/http';
import { call } from './proxy';

type UserRecord = {
  id: string;
  email: string;
  role: string;
  firstName: string;
  lastName: string;
  name: string;
  phone?: string | null;
  department?: string | null;
  designation?: string | null;
};

function setSession(res: Response, token: string, maxAgeMs: number) {
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: maxAgeMs,
  });
}

export async function login(req: Request, res: Response) {
  const result = await call<{ token: string; maxAgeMs: number; user: UserRecord }>(config.urls.user, 'POST', '/auth/login', req.body || {}, req);
  setSession(res, result.token, result.maxAgeMs);
  res.json({ user: result.user });
}

export async function logout(req: Request, res: Response) {
  res.clearCookie('token', { path: '/', httpOnly: true, sameSite: 'lax' });
  if (req.user) {
    await call(config.urls.user, 'POST', '/auth/logout', {}, req).catch(() => undefined);
  }
  res.json({ success: true });
}

export async function me(req: Request, res: Response) {
  try {
    const user = await call<UserRecord>(config.urls.user, 'GET', `/users/${req.user!.id}`, undefined, req);
    res.json(user);
  } catch {
    const name = req.user!.name || '';
    res.json({
      id: req.user!.id,
      email: req.user!.email,
      role: req.user!.role,
      name,
      firstName: name.split(' ')[0] || name,
      lastName: name.split(' ').slice(1).join(' '),
      stale: true,
    });
  }
}

export async function register(req: Request, res: Response) {
  const body = { ...(req.body || {}), role: 'STUDENT' };
  if (!body.usn || !body.departmentId || !body.semester) {
    throw new HttpError(400, 'USN, department, and semester are required');
  }
  const user = await call<UserRecord>(config.urls.user, 'POST', '/auth/register', body, req);
  try {
    await call(config.urls.student, 'POST', '/students', {
      id: user.id,
      userId: user.id,
      usn: body.usn,
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      phone: body.phone,
      departmentId: body.departmentId,
      semester: Number(body.semester),
      section: body.section || 'A',
      batch: body.batch || `${new Date().getFullYear()}-${new Date().getFullYear() + 4}`,
      cgpa: 0,
      admissionYear: Number(body.admissionYear || new Date().getFullYear()),
      address: body.address,
    }, req, { 'x-user-role': 'ADMIN', 'x-user-id': user.id });
    const session = await call<{ token: string; maxAgeMs: number; user: UserRecord }>(config.urls.user, 'POST', '/auth/login', {
      email: body.email,
      password: body.password,
      rememberMe: true,
    }, req);
    setSession(res, session.token, session.maxAgeMs);
    res.status(201).json({ user: session.user });
  } catch (error) {
    await call(config.urls.user, 'DELETE', `/users/${user.id}`, undefined, req, { 'x-user-role': 'ADMIN', 'x-user-id': 'gateway' }).catch(() => undefined);
    throw error;
  }
}

export async function createStudent(req: Request, res: Response) {
  const body = req.body || {};
  const user = await call<UserRecord>(config.urls.user, 'POST', '/users', { ...body, role: 'STUDENT', department: body.departmentId, designation: 'Student' }, req);
  try {
    const student = await call(config.urls.student, 'POST', '/students', { ...body, id: user.id, userId: user.id, email: user.email }, req);
    res.status(201).json(student);
  } catch (error) {
    await call(config.urls.user, 'DELETE', `/users/${user.id}`, undefined, req).catch(() => undefined);
    throw error;
  }
}

export async function createFaculty(req: Request, res: Response) {
  const user = await call(config.urls.user, 'POST', '/users', { ...(req.body || {}), role: 'FACULTY' }, req);
  res.status(201).json(user);
}

export async function enroll(req: Request, res: Response) {
  const { studentId, courseId } = req.body || {};
  if (!studentId || !courseId) throw new HttpError(400, 'studentId and courseId are required');
  const course = await call<{
    id: string;
    code: string;
    name: string;
    credits: number;
    semester: number;
    assignments: Array<{ section: string; facultyName: string }>;
  }>(config.urls.course, 'GET', `/courses/${courseId}`, undefined, req);
  const student = await call<{ id: string; name: string; usn: string; semester: number; section: string }>(config.urls.student, 'GET', `/students/${studentId}`, undefined, req);
  const faculty = course.assignments.find((assignment) => assignment.section === student.section) || course.assignments[0];
  await call(config.urls.course, 'POST', '/enrollments', {
    courseId,
    studentId,
    studentName: student.name,
    usn: student.usn,
    semester: student.semester,
    section: student.section,
    academicYear: '2025-26',
  }, req);
  try {
    const enrollment = await call(config.urls.student, 'POST', '/enrollments', {
      studentId,
      courseId,
      courseCode: course.code,
      courseName: course.name,
      credits: course.credits,
      semester: course.semester,
      academicYear: '2025-26',
      facultyName: faculty?.facultyName,
    }, req);
    res.status(201).json(enrollment);
  } catch (error) {
    await call(config.urls.course, 'DELETE', `/enrollments?studentId=${studentId}&courseId=${courseId}`, undefined, req).catch(() => undefined);
    throw error;
  }
}

export async function createAnnouncement(req: Request, res: Response) {
  const body = req.body || {};
  const audience = body.audience || 'ALL';
  const [students, faculty] = await Promise.all([
    call<Array<{ id: string }>>(config.urls.student, 'GET', '/students', undefined, req),
    call<{ users: Array<{ id: string }> }>(config.urls.user, 'GET', '/users?role=FACULTY&limit=100', undefined, req),
  ]);
  const recipientIds = new Set<string>();
  if (audience === 'ALL' || audience === 'STUDENT') students.forEach((student) => recipientIds.add(student.id));
  if (audience === 'ALL' || audience === 'FACULTY') faculty.users.forEach((person) => recipientIds.add(person.id));
  if (audience === 'ALL' || audience === 'ADMIN') recipientIds.add(req.user!.id);
  const announcement = await call(config.urls.notification, 'POST', '/announcements', { ...body, audience, recipientIds: [...recipientIds] }, req);
  res.status(201).json(announcement);
}

async function settled<T>(key: string, work: Promise<T>) {
  try {
    return { key, ok: true as const, data: await work };
  } catch (error) {
    return { key, ok: false as const, message: error instanceof Error ? error.message : 'unavailable' };
  }
}

export async function adminOverview(req: Request, res: Response) {
  const results = await Promise.all([
    settled('users', call(config.urls.user, 'GET', '/users/analytics/summary', undefined, req)),
    settled('students', call(config.urls.student, 'GET', '/students/analytics/enrollment', undefined, req)),
    settled('courses', call(config.urls.course, 'GET', '/analytics/summary', undefined, req)),
    settled('fees', call(config.urls.fee, 'GET', '/fees/analytics/collections', undefined, req)),
    settled('attendance', call(config.urls.attendance, 'GET', '/attendance/analytics/overview', undefined, req)),
    settled('complaints', call(config.urls.complaint, 'GET', '/complaints/summary', undefined, req)),
  ]);
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const result of results) {
    if (result.ok) data[result.key] = result.data;
    else errors[result.key] = result.message;
  }
  res.json({ ...data, errors });
}

export async function facultyOverview(req: Request, res: Response) {
  const results = await Promise.all([
    settled('teaching', call(config.urls.course, 'GET', '/faculty/me/summary', undefined, req)),
    settled('attendance', call(config.urls.attendance, 'GET', '/attendance/faculty/summary', undefined, req)),
    settled('complaints', call(config.urls.complaint, 'GET', '/complaints/summary', undefined, req)),
  ]);
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const result of results) {
    if (result.ok) data[result.key] = result.data;
    else errors[result.key] = result.message;
  }
  res.json({ ...data, errors });
}

export async function search(req: Request, res: Response) {
  const q = encodeURIComponent(String(req.query.q || ''));
  if (!q) return res.json({ students: [], courses: [], faculty: [] });
  const role = req.user!.role;
  const [students, courses, faculty] = await Promise.all([
    role === 'STUDENT' ? Promise.resolve([]) : call<unknown[]>(config.urls.student, 'GET', `/students?q=${q}`, undefined, req).catch(() => []),
    call<unknown[]>(config.urls.course, 'GET', `/courses?q=${q}`, undefined, req).catch(() => []),
    role === 'STUDENT' ? Promise.resolve({ users: [] }) : call<{ users: unknown[] }>(config.urls.user, 'GET', `/users?role=FACULTY&q=${q}`, undefined, req).catch(() => ({ users: [] })),
  ]);
  res.json({ students, courses, faculty: faculty.users || [] });
}
