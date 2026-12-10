import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Person = { id: string; firstName: string; lastName: string; designation?: string; usn?: string; section?: string; semester?: number };
type Course = { id: string; code: string; name: string; credits: number; semester: number; department: string; description: string; subjectId: string; facultyId: string };
type Slot = { id: string; courseId: string; dayOfWeek: string; startTime: string; endTime: string; room: string; section: string };
type Catalog = {
  academicYear: string;
  faculty: Person[];
  students: Person[];
  courses: Course[];
  enrollmentRules: Array<{ studentIds: string[]; courseIds: string[] }>;
  timetable: Slot[];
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

async function main() {
  if ((await prisma.course.count()) > 0) {
    console.log('course-service seed skipped; data already exists');
    return;
  }
  const catalog = loadCatalog();
  const students = new Map(catalog.students.map((student) => [student.id, student]));
  const courses = new Map(catalog.courses.map((course) => [course.id, course]));

  for (const course of catalog.courses) {
    await prisma.course.create({
      data: {
        id: course.id,
        code: course.code,
        name: course.name,
        credits: course.credits,
        semester: course.semester,
        department: course.department,
        description: course.description,
        subjects: { create: { id: course.subjectId, code: course.code, name: course.name, credits: course.credits } },
      },
    });
  }

  const enrollmentRows: Array<{ courseId: string; studentId: string; studentName: string; usn: string; semester: number; section: string; academicYear: string }> = [];
  for (const rule of catalog.enrollmentRules) {
    for (const studentId of rule.studentIds) {
      const student = students.get(studentId);
      if (!student) continue;
      for (const courseId of rule.courseIds) {
        enrollmentRows.push({
          courseId,
          studentId,
          studentName: `${student.firstName} ${student.lastName}`.replace(/\s+/g, ' ').trim(),
          usn: student.usn || studentId,
          semester: student.semester || 1,
          section: student.section || 'A',
          academicYear: catalog.academicYear,
        });
      }
    }
  }
  await prisma.courseEnrollment.createMany({ data: enrollmentRows });

  const sectionsByCourse = new Map<string, Set<string>>();
  for (const row of enrollmentRows) {
    const set = sectionsByCourse.get(row.courseId) || new Set<string>();
    set.add(row.section);
    sectionsByCourse.set(row.courseId, set);
  }

  const assignmentKeys = new Set<string>();
  for (const [courseId, sections] of sectionsByCourse) {
    const course = courses.get(courseId);
    if (!course) continue;
    for (const section of sections) {
      const key = `${courseId}:${course.facultyId}:${section}`;
      if (assignmentKeys.has(key)) continue;
      assignmentKeys.add(key);
      await prisma.courseAssignment.create({
        data: {
          courseId,
          subjectId: course.subjectId,
          facultyId: course.facultyId,
          facultyName: facultyName(catalog, course.facultyId),
          section,
          academicYear: catalog.academicYear,
        },
      });
    }
  }

  const timetable = [...catalog.timetable];
  for (const entry of catalog.timetable.filter((slot) => slot.section === 'A')) {
    const sections = sectionsByCourse.get(entry.courseId);
    if (!sections?.has('B')) continue;
    const exists = timetable.some((slot) => slot.section === 'B' && slot.courseId === entry.courseId && slot.dayOfWeek === entry.dayOfWeek && slot.startTime === entry.startTime);
    if (exists) continue;
    timetable.push({ ...entry, id: `${entry.id}-B`, section: 'B', room: entry.room.replace('NB', 'SB').replace('Lab', 'Lab-B') });
  }

  for (const entry of timetable) {
    const course = courses.get(entry.courseId);
    if (!course) continue;
    await prisma.timetableEntry.create({
      data: {
        id: entry.id,
        courseId: course.id,
        subjectId: course.subjectId,
        subjectName: course.name,
        courseCode: course.code,
        facultyId: course.facultyId,
        facultyName: facultyName(catalog, course.facultyId),
        dayOfWeek: entry.dayOfWeek,
        startTime: entry.startTime,
        endTime: entry.endTime,
        room: entry.room,
        section: entry.section,
        semester: course.semester,
      },
    });
  }

  console.log(`course-service seeded ${catalog.courses.length} courses, ${enrollmentRows.length} enrollments`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
