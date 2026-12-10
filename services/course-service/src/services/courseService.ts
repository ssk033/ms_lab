import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';

const courseInclude = { subjects: true, assignments: true } as const;

function campusNow() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const read = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return { day: read('weekday'), date: `${read('year')}-${read('month')}-${read('day')}`, time: `${read('hour')}:${read('minute')}` };
}

function mapCourse(course: {
  id: string;
  code: string;
  name: string;
  credits: number;
  semester: number;
  department: string;
  description: string | null;
  subjects: Array<{ id: string; code: string; name: string; credits: number }>;
  assignments: Array<{ id: string; facultyId: string; facultyName: string; section: string; subjectId: string; academicYear: string }>;
}) {
  return course;
}

export async function list(q: string) {
  const courses = await prisma.course.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { code: { contains: q, mode: 'insensitive' } },
            { department: { contains: q, mode: 'insensitive' } },
          ],
        }
      : undefined,
    include: courseInclude,
    orderBy: { code: 'asc' },
  });
  return courses.map(mapCourse);
}

export async function getById(id: string) {
  const course = await prisma.course.findUnique({ where: { id }, include: courseInclude });
  if (!course) throw new HttpError(404, 'Course not found');
  return mapCourse(course);
}

const courseSchema = z.object({
  id: z.string().min(3).optional(),
  code: z.string().min(2),
  name: z.string().min(2),
  credits: z.coerce.number().int().min(1).max(6),
  semester: z.coerce.number().int().min(1).max(8),
  department: z.string().min(2),
  description: z.string().optional(),
  facultyId: z.string().optional(),
  facultyName: z.string().optional(),
  section: z.string().optional(),
});

export async function create(body: unknown) {
  const data = courseSchema.parse(body);
  const id = data.id || `CRS${data.code.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`;
  const subjectId = `SUB${data.code.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`;
  const course = await prisma.course.create({
    data: {
      id,
      code: data.code.toUpperCase(),
      name: data.name,
      credits: data.credits,
      semester: data.semester,
      department: data.department.toUpperCase(),
      description: data.description,
      subjects: { create: { id: subjectId, code: data.code.toUpperCase(), name: data.name, credits: data.credits } },
      assignments: data.facultyId && data.facultyName
        ? {
            create: {
              subjectId,
              facultyId: data.facultyId,
              facultyName: data.facultyName,
              section: data.section || 'A',
              academicYear: '2025-26',
            },
          }
        : undefined,
    },
    include: courseInclude,
  });
  return mapCourse(course);
}

export async function update(id: string, body: unknown) {
  const data = courseSchema.partial().parse(body);
  const existing = await prisma.course.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Course not found');
  const course = await prisma.course.update({
    where: { id },
    data: {
      code: data.code?.toUpperCase(),
      name: data.name,
      credits: data.credits,
      semester: data.semester,
      department: data.department?.toUpperCase(),
      description: data.description,
    },
    include: courseInclude,
  });
  return mapCourse(course);
}

export async function remove(id: string) {
  const existing = await prisma.course.findUnique({ where: { id }, include: { enrollments: true } });
  if (!existing) throw new HttpError(404, 'Course not found');
  if (existing.enrollments.length > 0) throw new HttpError(409, 'Unenroll students before deleting this course');
  await prisma.course.delete({ where: { id } });
  return { success: true };
}

export async function mine(current: { id: string; role: string }) {
  if (current.role === 'FACULTY' || current.role === 'ADMIN') {
    const assignments = await prisma.courseAssignment.findMany({
      where: current.role === 'ADMIN' ? undefined : { facultyId: current.id },
      include: { course: { include: { subjects: true } } },
      orderBy: { course: { code: 'asc' } },
    });
    return assignments.map((assignment) => ({
      ...assignment.course,
      section: assignment.section,
      facultyId: assignment.facultyId,
      facultyName: assignment.facultyName,
      subjectId: assignment.subjectId,
      academicYear: assignment.academicYear,
    }));
  }
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { studentId: current.id },
    include: { course: { include: { subjects: true, assignments: true, timetable: true } } },
    orderBy: { course: { code: 'asc' } },
  });
  return enrollments.map((enrollment) => {
    const faculty = enrollment.course.assignments.find((assignment) => assignment.section === enrollment.section);
    const schedule = enrollment.course.timetable
      .filter((entry) => entry.section === enrollment.section)
      .map((entry) => `${entry.dayOfWeek.slice(0, 3)} ${entry.startTime}`);
    return {
      ...enrollment.course,
      section: enrollment.section,
      facultyName: faculty?.facultyName || enrollment.course.assignments[0]?.facultyName || 'Faculty to be announced',
      facultyId: faculty?.facultyId,
      schedule,
    };
  });
}

export async function students(courseId: string, section: string) {
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { courseId, ...(section ? { section } : {}) },
    orderBy: { usn: 'asc' },
  });
  return enrollments;
}

const assignmentSchema = z.object({
  facultyId: z.string().min(3),
  facultyName: z.string().min(2),
  section: z.string().min(1),
  subjectId: z.string().optional(),
  academicYear: z.string().default('2025-26'),
});

export async function assign(courseId: string, body: unknown) {
  const data = assignmentSchema.parse(body);
  const course = await prisma.course.findUnique({ where: { id: courseId }, include: { subjects: true } });
  if (!course) throw new HttpError(404, 'Course not found');
  const subjectId = data.subjectId || course.subjects[0]?.id;
  if (!subjectId) throw new HttpError(400, 'Course has no subject');
  return prisma.courseAssignment.upsert({
    where: { courseId_facultyId_section: { courseId, facultyId: data.facultyId, section: data.section } },
    update: { facultyName: data.facultyName, subjectId, academicYear: data.academicYear },
    create: { courseId, facultyId: data.facultyId, facultyName: data.facultyName, section: data.section, subjectId, academicYear: data.academicYear },
  });
}

const dayOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function withClock<T extends { dayOfWeek: string; startTime: string; endTime: string }>(entries: T[]) {
  const now = campusNow();
  return {
    today: now.day,
    date: now.date,
    time: now.time,
    entries: entries
      .map((entry) => ({
        ...entry,
        isToday: entry.dayOfWeek === now.day,
        isCurrent: entry.dayOfWeek === now.day && entry.startTime <= now.time && now.time < entry.endTime,
        isUpcoming: entry.dayOfWeek === now.day && entry.startTime >= now.time,
      }))
      .sort((a, b) => dayOrder.indexOf(a.dayOfWeek) - dayOrder.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime)),
  };
}

export async function timetableFor(current: { id: string; role: string }) {
  if (current.role === 'FACULTY') {
    const entries = await prisma.timetableEntry.findMany({ where: { facultyId: current.id } });
    const ordered = entries.sort((a, b) => dayOrder.indexOf(a.dayOfWeek) - dayOrder.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime));
    return withClock(ordered);
  }
  const enrollments = await prisma.courseEnrollment.findMany({ where: { studentId: current.id } });
  if (enrollments.length === 0) return withClock([]);
  const entries = await prisma.timetableEntry.findMany({
    where: { OR: enrollments.map((enrollment) => ({ courseId: enrollment.courseId, section: enrollment.section })) },
  });
  const ordered = entries.sort((a, b) => dayOrder.indexOf(a.dayOfWeek) - dayOrder.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime));
  return withClock(ordered);
}

export async function allTimetable(query: { section?: string; semester?: string; facultyId?: string }) {
  const entries = await prisma.timetableEntry.findMany({
    where: {
      section: query.section || undefined,
      semester: query.semester ? Number(query.semester) : undefined,
      facultyId: query.facultyId || undefined,
    },
  });
  return withClock(entries.sort((a, b) => dayOrder.indexOf(a.dayOfWeek) - dayOrder.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime)));
}

const timetableSchema = z.object({
  id: z.string().optional(),
  courseId: z.string(),
  subjectId: z.string(),
  subjectName: z.string(),
  courseCode: z.string(),
  facultyId: z.string(),
  facultyName: z.string(),
  dayOfWeek: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  room: z.string(),
  section: z.string(),
  semester: z.coerce.number().int(),
});

export async function createTimetable(body: unknown) {
  const data = timetableSchema.parse(body);
  return prisma.timetableEntry.create({ data: { ...data, id: data.id || `TT${Date.now()}` } });
}

export async function deleteTimetable(id: string) {
  await prisma.timetableEntry.delete({ where: { id } });
  return { success: true };
}

const enrollmentSchema = z.object({
  courseId: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  usn: z.string(),
  semester: z.coerce.number().int(),
  section: z.string(),
  academicYear: z.string().default('2025-26'),
});

export async function enroll(body: unknown) {
  const data = enrollmentSchema.parse(body);
  const course = await prisma.course.findUnique({ where: { id: data.courseId } });
  if (!course) throw new HttpError(404, 'Course not found');
  return prisma.courseEnrollment.create({ data });
}

export async function unenroll(studentId: string, courseId: string) {
  await prisma.courseEnrollment.deleteMany({ where: { studentId, courseId } });
  return { success: true };
}

export async function analytics() {
  const [courses, subjects, assignments, enrollments] = await Promise.all([
    prisma.course.count(),
    prisma.subject.count(),
    prisma.courseAssignment.count(),
    prisma.courseEnrollment.count(),
  ]);
  return { totalCourses: courses, totalSubjects: subjects, assignments, enrollments };
}

export async function facultySummary(facultyId: string) {
  const assignments = await prisma.courseAssignment.findMany({
    where: { facultyId },
    include: { course: true },
  });
  const courseIds = [...new Set(assignments.map((assignment) => assignment.courseId))];
  const enrollments = courseIds.length
    ? await prisma.courseEnrollment.findMany({ where: { courseId: { in: courseIds } } })
    : [];
  const relevant = enrollments.filter((enrollment) =>
    assignments.some((assignment) => assignment.courseId === enrollment.courseId && assignment.section === enrollment.section)
  );
  const timetable = await timetableFor({ id: facultyId, role: 'FACULTY' });
  return {
    assignedCourses: assignments.map((assignment) => ({
      id: assignment.course.id,
      code: assignment.course.code,
      name: assignment.course.name,
      credits: assignment.course.credits,
      section: assignment.section,
      semester: assignment.course.semester,
      subjectId: assignment.subjectId,
      students: relevant.filter((enrollment) => enrollment.courseId === assignment.courseId && enrollment.section === assignment.section).length,
    })),
    studentCount: new Set(relevant.map((enrollment) => enrollment.studentId)).size,
    todayClasses: timetable.entries.filter((entry) => entry.isToday),
    timetable,
  };
}
