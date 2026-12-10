import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Catalog = {
  admin: { id: string };
  faculty: Array<{ id: string }>;
  students: Array<{ id: string }>;
  announcements: Array<{ id: string; title: string; message: string; audience: string; eventDate?: string; createdBy: string; createdAt: string }>;
  notifications: Array<{ id: string; eventId?: string | null; recipientId: string; title: string; message: string; type: string; isRead: boolean; createdAt: string }>;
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
  if ((await prisma.notification.count()) > 0) {
    console.log('notification-service seed skipped; data already exists');
    return;
  }
  const catalog = loadCatalog();
  for (const announcement of catalog.announcements) {
    await prisma.announcement.create({
      data: {
        id: announcement.id,
        title: announcement.title,
        message: announcement.message,
        audience: announcement.audience,
        eventDate: announcement.eventDate ? new Date(announcement.eventDate) : undefined,
        createdBy: announcement.createdBy,
        createdAt: new Date(announcement.createdAt),
      },
    });
  }

  const recipientsFor = (audience: string) => {
    const students = catalog.students.map((student) => student.id);
    const faculty = catalog.faculty.map((person) => person.id);
    const admins = [catalog.admin.id];
    if (audience === 'STUDENT') return students;
    if (audience === 'FACULTY') return faculty;
    if (audience === 'ADMIN') return admins;
    return [...students, ...faculty, ...admins];
  };

  const fanout = catalog.announcements.flatMap((announcement) =>
    recipientsFor(announcement.audience).map((recipientId) => ({
      eventId: `seed-${announcement.id}-${recipientId}`,
      recipientId,
      title: announcement.title,
      message: announcement.message,
      type: 'ANNOUNCEMENT',
      isRead: false,
      createdAt: new Date(announcement.createdAt),
      metadata: { announcementId: announcement.id, eventDate: announcement.eventDate || null },
    }))
  );
  await prisma.notification.createMany({ data: fanout });
  await prisma.notification.createMany({
    data: catalog.notifications.map((notification) => ({
      id: notification.id,
      eventId: notification.eventId,
      recipientId: notification.recipientId,
      title: notification.title,
      message: notification.message,
      type: notification.type,
      isRead: notification.isRead,
      createdAt: new Date(notification.createdAt),
    })),
  });
  console.log(`notification-service seeded ${fanout.length + catalog.notifications.length} notifications`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
