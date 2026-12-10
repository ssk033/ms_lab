import { AttendanceStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';

type FlatRecord = {
  id: string;
  status: AttendanceStatus;
  studentId: string;
  studentName: string;
  usn: string;
  date: Date;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  courseId: string;
  facultyName: string;
};

const LOW_ATTENDANCE = 75;

function percentage(present: number, total: number) {
  if (total === 0) return 0;
  return Math.round((present / total) * 1000) / 10;
}

function monthKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(date);
}

function monthLabel(key: string) {
  const [year, month] = key.split('-');
  return new Date(Date.UTC(Number(year), Number(month) - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
}

export function buildSummary(studentId: string, records: FlatRecord[]) {
  const present = records.filter((record) => record.status === 'PRESENT').length;
  const absent = records.filter((record) => record.status === 'ABSENT').length;
  const late = records.filter((record) => record.status === 'LATE').length;
  const total = records.length;
  const bySubject = new Map<string, { subjectId: string; code: string; name: string; present: number; absent: number; late: number; total: number }>();
  const byMonth = new Map<string, { present: number; total: number }>();

  for (const record of records) {
    const subject = bySubject.get(record.subjectId) || {
      subjectId: record.subjectId,
      code: record.subjectCode,
      name: record.subjectName,
      present: 0,
      absent: 0,
      late: 0,
      total: 0,
    };
    subject.total += 1;
    if (record.status === 'PRESENT') subject.present += 1;
    if (record.status === 'ABSENT') subject.absent += 1;
    if (record.status === 'LATE') subject.late += 1;
    bySubject.set(record.subjectId, subject);

    const key = monthKey(record.date);
    const month = byMonth.get(key) || { present: 0, total: 0 };
    month.total += 1;
    if (record.status === 'PRESENT') month.present += 1;
    byMonth.set(key, month);
  }

  const subjects = [...bySubject.values()]
    .map((subject) => ({
      ...subject,
      percentage: percentage(subject.present, subject.total),
      lowAttendance: percentage(subject.present, subject.total) < LOW_ATTENDANCE,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));

  const monthly = [...byMonth.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, value]) => ({
      month: monthLabel(key),
      key,
      percentage: percentage(value.present, value.total),
    }));

  const recent = [...records]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 8)
    .map((record) => ({
      id: record.id,
      date: record.date,
      subject: record.subjectName,
      code: record.subjectCode,
      status: record.status,
      facultyName: record.facultyName,
    }));

  const overall = percentage(present, total);
  return {
    studentId,
    percentage: overall,
    present,
    absent,
    late,
    total,
    lowAttendance: total > 0 && overall < LOW_ATTENDANCE,
    subjects,
    monthly,
    recent,
    formula: '(Present classes / Total conducted classes) * 100. Late is recorded separately and is not counted as present.',
  };
}

async function recordsFor(studentId: string): Promise<FlatRecord[]> {
  const rows = await prisma.attendanceRecord.findMany({
    where: { studentId },
    include: { session: { include: { subject: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    studentId: row.studentId,
    studentName: row.studentName,
    usn: row.usn,
    date: row.session.date,
    subjectId: row.session.subjectId,
    subjectCode: row.session.subject.code,
    subjectName: row.session.subject.name,
    courseId: row.session.courseId,
    facultyName: row.session.facultyName,
  }));
}

export async function summaryFor(studentId: string) {
  return buildSummary(studentId, await recordsFor(studentId));
}

const markSchema = z.object({
  courseId: z.string().min(3),
  subjectId: z.string().min(3),
  subjectCode: z.string().min(2),
  subjectName: z.string().min(2),
  courseCode: z.string().min(2),
  section: z.string().min(1),
  date: z.string().min(8),
  topic: z.string().optional(),
  records: z.array(z.object({
    studentId: z.string().min(3),
    studentName: z.string().min(1),
    usn: z.string().min(3),
    status: z.enum(['PRESENT', 'ABSENT', 'LATE']),
  })).min(1),
});

export async function markSession(body: unknown, actorUser: { id: string; name: string }) {
  const data = markSchema.parse(body);
  const date = new Date(`${data.date.slice(0, 10)}T00:00:00.000Z`);
  await prisma.attendanceSubject.upsert({
    where: { id: data.subjectId },
    update: { name: data.subjectName, code: data.subjectCode, courseId: data.courseId, courseCode: data.courseCode },
    create: { id: data.subjectId, name: data.subjectName, code: data.subjectCode, courseId: data.courseId, courseCode: data.courseCode },
  });

  let session = await prisma.attendanceSession.findFirst({
    where: { courseId: data.courseId, subjectId: data.subjectId, section: data.section, date },
  });
  if (!session) {
    session = await prisma.attendanceSession.create({
      data: {
        subjectId: data.subjectId,
        courseId: data.courseId,
        section: data.section,
        facultyId: actorUser.id,
        facultyName: actorUser.name || actorUser.id,
        date,
        topic: data.topic,
      },
    });
  }

  for (const record of data.records) {
    await prisma.attendanceRecord.upsert({
      where: { sessionId_studentId: { sessionId: session.id, studentId: record.studentId } },
      update: { status: record.status, markedBy: actorUser.id, markedAt: new Date(), studentName: record.studentName, usn: record.usn },
      create: {
        sessionId: session.id,
        studentId: record.studentId,
        studentName: record.studentName,
        usn: record.usn,
        status: record.status,
        markedBy: actorUser.id,
      },
    });
  }

  return { sessionId: session.id, saved: data.records.length };
}

export async function updateRecord(id: string, body: unknown, markedBy: string) {
  const data = z.object({ status: z.enum(['PRESENT', 'ABSENT', 'LATE']) }).parse(body);
  const existing = await prisma.attendanceRecord.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Attendance record not found');
  return prisma.attendanceRecord.update({
    where: { id },
    data: { status: data.status, markedBy, markedAt: new Date() },
  });
}

export async function listSessions(actorUser: { id: string; role: string }, query: { courseId?: string; date?: string }) {
  const where: { courseId?: string; facultyId?: string; date?: Date } = {};
  if (query.courseId) where.courseId = query.courseId;
  if (actorUser.role === 'FACULTY') where.facultyId = actorUser.id;
  if (query.date) where.date = new Date(`${query.date.slice(0, 10)}T00:00:00.000Z`);
  const sessions = await prisma.attendanceSession.findMany({
    where,
    include: { subject: true, records: true },
    orderBy: { date: 'desc' },
    take: 40,
  });
  return sessions.map((session) => ({
    id: session.id,
    courseId: session.courseId,
    section: session.section,
    date: session.date,
    topic: session.topic,
    facultyName: session.facultyName,
    subject: session.subject.name,
    code: session.subject.code,
    present: session.records.filter((record) => record.status === 'PRESENT').length,
    total: session.records.length,
  }));
}

export async function analytics() {
  const rows = await prisma.attendanceRecord.findMany({ include: { session: { include: { subject: true } } } });
  const byStudent = new Map<string, { present: number; total: number }>();
  const bySubject = new Map<string, { code: string; name: string; present: number; total: number }>();
  for (const row of rows) {
    const student = byStudent.get(row.studentId) || { present: 0, total: 0 };
    student.total += 1;
    if (row.status === 'PRESENT') student.present += 1;
    byStudent.set(row.studentId, student);
    const subject = bySubject.get(row.session.subjectId) || {
      code: row.session.subject.code,
      name: row.session.subject.name,
      present: 0,
      total: 0,
    };
    subject.total += 1;
    if (row.status === 'PRESENT') subject.present += 1;
    bySubject.set(row.session.subjectId, subject);
  }
  const studentPercentages = [...byStudent.values()].map((value) => percentage(value.present, value.total));
  const averagePercentage = studentPercentages.length
    ? Math.round((studentPercentages.reduce((sum, value) => sum + value, 0) / studentPercentages.length) * 10) / 10
    : 0;
  return {
    averagePercentage,
    studentsTracked: byStudent.size,
    conductedClasses: await prisma.attendanceSession.count(),
    bySubject: [...bySubject.values()]
      .map((subject) => ({ ...subject, percentage: percentage(subject.present, subject.total) }))
      .sort((a, b) => a.code.localeCompare(b.code)),
  };
}

export async function facultySummary(facultyId: string) {
  const sessions = await prisma.attendanceSession.findMany({ where: { facultyId }, include: { records: true } });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const todaySessions = sessions.filter((session) => session.date.toISOString().slice(0, 10) === today);
  return {
    sessionsMarked: sessions.length,
    todaySessions: todaySessions.length,
    recordsMarked: sessions.reduce((sum, session) => sum + session.records.length, 0),
  };
}
