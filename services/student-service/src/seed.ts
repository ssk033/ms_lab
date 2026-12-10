import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Person = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  department?: string;
  designation?: string;
  usn?: string;
  semester?: number;
  section?: string;
  batch?: string;
  cgpa?: number;
  admissionYear?: number;
  dateOfBirth?: string;
  address?: string;
  status?: string;
};

type Course = {
  id: string;
  code: string;
  name: string;
  credits: number;
  semester: number;
  facultyId: string;
};

type Catalog = {
  academicYear: string;
  departments: Array<{ id: string; code: string; name: string }>;
  faculty: Person[];
  students: Person[];
  courses: Course[];
  enrollmentRules: Array<{ studentIds: string[]; courseIds: string[] }>;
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
  if ((await prisma.student.count()) > 0) {
    console.log('student-service seed skipped; data already exists');
    return;
  }
  const catalog = loadCatalog();
  await prisma.department.createMany({ data: catalog.departments });
  for (const student of catalog.students) {
    await prisma.student.create({
      data: {
        id: student.id,
        userId: student.id,
        usn: student.usn!,
        firstName: student.firstName,
        lastName: student.lastName,
        email: student.email.toLowerCase(),
        phone: student.phone,
        departmentId: student.department!,
        semester: student.semester!,
        section: student.section!,
        batch: student.batch!,
        cgpa: student.cgpa || 0,
        admissionYear: student.admissionYear!,
        dateOfBirth: student.dateOfBirth ? new Date(student.dateOfBirth) : undefined,
        address: student.address,
        status: student.status || 'ACTIVE',
      },
    });
  }
  const courses = new Map(catalog.courses.map((course) => [course.id, course]));
  const enrollments = [];
  for (const rule of catalog.enrollmentRules) {
    for (const studentId of rule.studentIds) {
      for (const courseId of rule.courseIds) {
        const course = courses.get(courseId);
        if (!course) continue;
        enrollments.push({
          studentId,
          courseId,
          courseCode: course.code,
          courseName: course.name,
          credits: course.credits,
          semester: course.semester,
          academicYear: catalog.academicYear,
          facultyName: facultyName(catalog, course.facultyId),
        });
      }
    }
  }
  await prisma.enrollment.createMany({ data: enrollments });
  console.log(`student-service seeded ${catalog.students.length} students and ${enrollments.length} enrollments`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
