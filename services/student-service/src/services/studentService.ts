import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';

const studentSchema = z.object({
  id: z.string().min(3),
  userId: z.string().min(3).optional(),
  usn: z.string().min(3),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  departmentId: z.string().min(2),
  semester: z.coerce.number().int().min(1).max(8),
  section: z.string().min(1).default('A'),
  batch: z.string().min(4),
  cgpa: z.coerce.number().min(0).max(10).default(0),
  admissionYear: z.coerce.number().int(),
  dateOfBirth: z.string().optional(),
  address: z.string().optional(),
  status: z.string().default('ACTIVE'),
});

const enrollmentSchema = z.object({
  studentId: z.string().min(3),
  courseId: z.string().min(3),
  courseCode: z.string().min(2),
  courseName: z.string().min(2),
  credits: z.coerce.number().int(),
  semester: z.coerce.number().int(),
  academicYear: z.string().min(4),
  facultyName: z.string().optional(),
});

function mapStudent(student: {
  id: string;
  userId: string;
  usn: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  semester: number;
  section: string;
  batch: string;
  cgpa: number;
  admissionYear: number;
  dateOfBirth: Date | null;
  address: string | null;
  status: string;
  department: { id: string; code: string; name: string };
  enrollments?: Array<{
    id: string;
    courseId: string;
    courseCode: string;
    courseName: string;
    credits: number;
    semester: number;
    academicYear: string;
    facultyName: string | null;
  }>;
}) {
  return {
    id: student.id,
    userId: student.userId,
    usn: student.usn,
    firstName: student.firstName,
    lastName: student.lastName,
    name: `${student.firstName} ${student.lastName}`.trim(),
    email: student.email,
    phone: student.phone,
    semester: student.semester,
    section: student.section,
    batch: student.batch,
    cgpa: student.cgpa,
    admissionYear: student.admissionYear,
    dateOfBirth: student.dateOfBirth,
    address: student.address,
    status: student.status,
    department: student.department,
    enrollments: student.enrollments || [],
  };
}

const include = { department: true, enrollments: true } as const;

export async function listDepartments() {
  return prisma.department.findMany({ orderBy: { code: 'asc' } });
}

export async function getById(id: string) {
  const student = await prisma.student.findUnique({ where: { id }, include });
  if (!student) throw new HttpError(404, 'Student profile not found');
  return mapStudent(student);
}

export async function list(query: { q?: string; department?: string; semester?: string }) {
  const where: {
    departmentId?: string;
    semester?: number;
    OR?: object[];
  } = {};
  if (query.department) where.departmentId = query.department;
  if (query.semester) where.semester = Number(query.semester);
  if (query.q) {
    const q = query.q.trim();
    where.OR = [
      { firstName: { contains: q, mode: 'insensitive' } },
      { lastName: { contains: q, mode: 'insensitive' } },
      { usn: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { id: { contains: q, mode: 'insensitive' } },
    ];
  }
  const students = await prisma.student.findMany({ where, include, orderBy: { usn: 'asc' } });
  return students.map(mapStudent);
}

export async function create(body: unknown) {
  const data = studentSchema.parse(body);
  const department = await prisma.department.findUnique({ where: { id: data.departmentId } });
  if (!department) throw new HttpError(400, 'Unknown department');
  const student = await prisma.student.create({
    data: {
      id: data.id,
      userId: data.userId || data.id,
      usn: data.usn.toUpperCase(),
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email.toLowerCase(),
      phone: data.phone,
      departmentId: data.departmentId,
      semester: data.semester,
      section: data.section,
      batch: data.batch,
      cgpa: data.cgpa,
      admissionYear: data.admissionYear,
      dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      address: data.address,
      status: data.status,
    },
    include,
  });
  return mapStudent(student);
}

export async function update(id: string, body: unknown, isAdmin: boolean) {
  const existing = await prisma.student.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Student profile not found');
  const schema = z.object({
    phone: z.string().optional(),
    address: z.string().optional(),
    semester: z.coerce.number().int().optional(),
    section: z.string().optional(),
    cgpa: z.coerce.number().optional(),
    status: z.string().optional(),
    departmentId: z.string().optional(),
  });
  const data = schema.parse(body);
  if (!isAdmin) {
    delete data.semester;
    delete data.section;
    delete data.cgpa;
    delete data.status;
    delete data.departmentId;
  }
  const student = await prisma.student.update({ where: { id }, data, include });
  return mapStudent(student);
}

export async function enroll(body: unknown) {
  const data = enrollmentSchema.parse(body);
  const student = await prisma.student.findUnique({ where: { id: data.studentId } });
  if (!student) throw new HttpError(404, 'Student profile not found');
  const enrollment = await prisma.enrollment.create({ data });
  return enrollment;
}

export async function unenroll(studentId: string, courseId: string) {
  if (!studentId || !courseId) throw new HttpError(400, 'studentId and courseId are required');
  await prisma.enrollment.deleteMany({ where: { studentId, courseId } });
  return { success: true };
}

export async function analytics() {
  const [total, departments, semesters] = await Promise.all([
    prisma.student.count(),
    prisma.student.groupBy({ by: ['departmentId'], _count: { _all: true } }),
    prisma.student.groupBy({ by: ['semester'], _count: { _all: true }, orderBy: { semester: 'asc' } }),
  ]);
  const departmentRows = await prisma.department.findMany();
  const names = new Map(departmentRows.map((department) => [department.id, department]));
  return {
    total,
    byDepartment: departments.map((row) => ({
      code: row.departmentId,
      department: names.get(row.departmentId)?.name || row.departmentId,
      count: row._count._all,
    })),
    bySemester: semesters.map((row) => ({ semester: row.semester, count: row._count._all })),
  };
}

export async function fetchAttendanceSummary(studentId: string) {
  const base = process.env.ATTENDANCE_SERVICE_URL || 'http://attendance-service:4003';
  const timeoutMs = Number(process.env.ATTENDANCE_TIMEOUT_MS || 3000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  console.log(`Synchronous call: student-service -> attendance-service summary for ${studentId}`);
  try {
    const response = await fetch(`${base}/internal/attendance/${studentId}/summary`, {
      headers: { 'x-internal-key': process.env.INTERNAL_API_KEY || '' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const data = (await response.json()) as Record<string, unknown>;
    return { available: true, ...data };
  } catch (error) {
    console.warn(`Attendance service unavailable for ${studentId}. Returning fallback. ${(error as Error).message}`);
    return {
      available: false as const,
      status: 'temporarily_unavailable',
      message: 'Attendance is temporarily unavailable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function dashboard(studentId: string) {
  const student = await getById(studentId);
  const attendance = await fetchAttendanceSummary(studentId);
  return {
    student,
    enrolledCourses: student.enrollments.length,
    attendance,
  };
}
