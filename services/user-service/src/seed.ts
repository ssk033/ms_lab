import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

type Catalog = {
  password: string;
  admin: Person;
  faculty: Person[];
  students: Person[];
};

type Person = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  department?: string;
  designation?: string;
  cabin?: string;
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

async function main() {
  const existing = await prisma.user.count();
  if (existing > 0) {
    console.log('user-service seed skipped; data already exists');
    return;
  }
  const catalog = loadCatalog();
  const passwordHash = await bcrypt.hash(catalog.password, 10);
  const people: Array<Person & { role: Role }> = [
    { ...catalog.admin, role: 'ADMIN' },
    ...catalog.faculty.map((person) => ({ ...person, role: 'FACULTY' as Role })),
    ...catalog.students.map((person) => ({ ...person, role: 'STUDENT' as Role, designation: 'Student' })),
  ];

  for (const person of people) {
    await prisma.user.create({
      data: {
        id: person.id,
        email: person.email.toLowerCase(),
        passwordHash,
        role: person.role,
        firstName: person.firstName,
        lastName: person.lastName,
        phone: person.phone,
        department: person.department,
        designation: person.designation,
        cabin: person.cabin,
      },
    });
  }

  await prisma.activityLog.createMany({
    data: [
      { userId: 'ADM001', action: 'SYSTEM_SEEDED', details: 'Campus360 demo data loaded', createdAt: new Date('2026-08-01T04:00:00.000Z') },
      { userId: 'STU001', action: 'LOGIN', details: 'student@campus360.com', createdAt: new Date('2026-12-09T03:30:00.000Z') },
      { userId: 'FAC001', action: 'LOGIN', details: 'faculty@campus360.com', createdAt: new Date('2026-12-09T02:10:00.000Z') },
      { userId: 'ADM001', action: 'LOGIN', details: 'admin@campus360.com', createdAt: new Date('2026-12-09T04:05:00.000Z') },
    ],
  });
  console.log(`user-service seeded ${people.length} users`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
