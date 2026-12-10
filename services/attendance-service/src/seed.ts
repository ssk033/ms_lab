import fs from 'fs';
import path from 'path';
import { AttendanceStatus, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Catalog = {
  faculty: Array<{ id: string; firstName: string; lastName: string; designation?: string }>;
  students: Array<{ id: string; firstName: string; lastName: string; usn: string; section: string }>;
  courses: Array<{ id: string; code: string; name: string; subjectId: string; facultyId: string }>;
  enrollmentRules: Array<{ studentIds: string[]; courseIds: string[] }>;
  attendanceOverrides: Record<string, Record<string, { present: number; absent: number; late: number }>>;
};

function loadCatalog(): Catalog {
  const candidates = [
    path.join(process.cwd(), 'catalog.json'),
    path.join(process.cwd(), '..', '..', 'infrastructure', 'seed-data', 'catalog.json'),
  ];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) throw new Error('catalog.json not found');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function facultyName(catalog: Catalog, id: string) {
  const faculty = catalog.faculty.find((person) => person.id === id);
  if (!faculty) return id;
  const title = faculty.designation === 'Professor' ? 'Dr.' : 'Prof.';
  return `${title} ${faculty.firstName} ${faculty.lastName}`;
}

function hash(value: string) {
  let h = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    h ^= value.charCodeAt(index);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sessionDates(count: number, offset: number) {
  const dates: Date[] = [];
  const cursor = new Date(Date.UTC(2026, 7, 3 + offset));
  while (dates.length < count) {
    if (cursor.getUTCDay() !== 0) dates.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 2);
  }
  return dates;
}

async function main() {
  if ((await prisma.attendanceRecord.count()) > 0) {
    console.log('attendance-service seed skipped; data already exists');
    return;
  }
  const catalog = loadCatalog();
  const students = new Map(catalog.students.map((student) => [student.id, student]));
  const courses = new Map(catalog.courses.map((course) => [course.id, course]));
  const groups = new Map<string, { courseId: string; section: string; studentIds: string[] }>();

  for (const rule of catalog.enrollmentRules) {
    for (const studentId of rule.studentIds) {
      const student = students.get(studentId);
      if (!student) continue;
      for (const courseId of rule.courseIds) {
        const key = `${courseId}:${student.section}`;
        const group = groups.get(key) || { courseId, section: student.section, studentIds: [] };
        group.studentIds.push(studentId);
        groups.set(key, group);
      }
    }
  }

  for (const course of catalog.courses) {
    await prisma.attendanceSubject.create({
      data: { id: course.subjectId, code: course.code, name: course.name, courseId: course.id, courseCode: course.code },
    });
  }

  let sessionCount = 0;
  let recordCount = 0;
  let courseIndex = 0;
  for (const group of groups.values()) {
    const course = courses.get(group.courseId);
    if (!course) continue;
    const override = group.section === 'A' ? catalog.attendanceOverrides.STU001?.[course.id] : undefined;
    const count = override ? override.present + override.absent + override.late : 12;
    const dates = sessionDates(count, courseIndex % 5);
    courseIndex += 1;
    for (let index = 0; index < dates.length; index += 1) {
      const session = await prisma.attendanceSession.create({
        data: {
          subjectId: course.subjectId,
          courseId: course.id,
          section: group.section,
          facultyId: course.facultyId,
          facultyName: facultyName(catalog, course.facultyId),
          date: dates[index],
          topic: `${course.name} session ${index + 1}`,
        },
      });
      sessionCount += 1;
      const records = group.studentIds.map((studentId) => {
        const student = students.get(studentId)!;
        const personalOverride = catalog.attendanceOverrides[studentId]?.[course.id];
        let status: AttendanceStatus;
        if (personalOverride && personalOverride.present + personalOverride.absent + personalOverride.late === count) {
          const sequence: AttendanceStatus[] = [
            ...Array(personalOverride.absent).fill('ABSENT'),
            ...Array(personalOverride.late).fill('LATE'),
            ...Array(personalOverride.present).fill('PRESENT'),
          ];
          status = sequence[index] || 'PRESENT';
        } else {
          const random = mulberry32(hash(`${studentId}:${course.id}:${index}`));
          const rate = 0.74 + (hash(`${studentId}:${course.id}`) % 22) / 100;
          const roll = random();
          status = roll < rate ? 'PRESENT' : roll < rate + 0.04 ? 'LATE' : 'ABSENT';
        }
        return {
          sessionId: session.id,
          studentId,
          studentName: `${student.firstName} ${student.lastName}`.trim(),
          usn: student.usn,
          status,
          markedBy: course.facultyId,
        };
      });
      await prisma.attendanceRecord.createMany({ data: records });
      recordCount += records.length;
    }
  }
  console.log(`attendance-service seeded ${sessionCount} sessions and ${recordCount} records`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
