import fs from 'fs';
import path from 'path';
import { ComplaintStatus, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Catalog = {
  students: Array<{ id: string; firstName: string; lastName: string; usn: string }>;
  complaints: Array<{
    id: string;
    studentId: string;
    category: string;
    subject: string;
    description: string;
    status: ComplaintStatus;
    priority: string;
    assignedTo: string | null;
    assigneeName: string | null;
    createdAt: string;
  }>;
  complaintComments: Array<{ id: string; complaintId: string; authorId: string; authorName: string; authorRole: string; message: string; createdAt: string }>;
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
  if ((await prisma.complaint.count()) > 0) {
    console.log('complaint-service seed skipped; data already exists');
    return;
  }
  const catalog = loadCatalog();
  const students = new Map(catalog.students.map((student) => [student.id, student]));
  for (const complaint of catalog.complaints) {
    const student = students.get(complaint.studentId);
    await prisma.complaint.create({
      data: {
        id: complaint.id,
        studentId: complaint.studentId,
        studentName: student ? `${student.firstName} ${student.lastName}`.trim() : complaint.studentId,
        usn: student?.usn || '',
        category: complaint.category,
        subject: complaint.subject,
        description: complaint.description,
        status: complaint.status,
        priority: complaint.priority,
        assignedTo: complaint.assignedTo,
        assigneeName: complaint.assigneeName,
        createdAt: new Date(complaint.createdAt),
      },
    });
  }
  await prisma.complaintComment.createMany({
    data: catalog.complaintComments.map((comment) => ({ ...comment, createdAt: new Date(comment.createdAt) })),
  });
  console.log(`complaint-service seeded ${catalog.complaints.length} complaints`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
