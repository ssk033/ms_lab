import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';

export async function list(recipientId: string, query: { limit?: string; unread?: string }) {
  const limit = Math.min(Number(query.limit || 50), 100);
  return prisma.notification.findMany({
    where: { recipientId, ...(query.unread === 'true' ? { isRead: false } : {}) },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

export async function unreadCount(recipientId: string) {
  return prisma.notification.count({ where: { recipientId, isRead: false } });
}

export async function markRead(recipientId: string, id: string) {
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing || existing.recipientId !== recipientId) throw new HttpError(404, 'Notification not found');
  return prisma.notification.update({ where: { id }, data: { isRead: true } });
}

export async function readAll(recipientId: string) {
  await prisma.notification.updateMany({ where: { recipientId, isRead: false }, data: { isRead: true } });
  return { success: true };
}

export async function announcements() {
  return prisma.announcement.findMany({ orderBy: { createdAt: 'desc' } });
}

export async function upcoming() {
  const now = new Date();
  return prisma.announcement.findMany({
    where: { eventDate: { gte: now } },
    orderBy: { eventDate: 'asc' },
    take: 6,
  });
}

const announcementSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(3),
  message: z.string().min(3),
  audience: z.enum(['ALL', 'STUDENT', 'FACULTY', 'ADMIN']).default('ALL'),
  eventDate: z.string().optional(),
  recipientIds: z.array(z.string()).default([]),
});

export async function createAnnouncement(body: unknown, createdBy: string) {
  const data = announcementSchema.parse(body);
  const id = data.id || `ANN${Date.now().toString().slice(-6)}`;
  const announcement = await prisma.announcement.create({
    data: {
      id,
      title: data.title,
      message: data.message,
      audience: data.audience,
      eventDate: data.eventDate ? new Date(data.eventDate) : undefined,
      createdBy,
    },
  });
  if (data.recipientIds.length > 0) {
    await prisma.notification.createMany({
      data: data.recipientIds.map((recipientId) => ({
        eventId: `announcement-${id}-${recipientId}`,
        recipientId,
        title: data.title,
        message: data.message,
        type: 'ANNOUNCEMENT',
        metadata: { announcementId: id, eventDate: data.eventDate || null },
      })),
    });
  }
  return announcement;
}

export async function removeAnnouncement(id: string) {
  await prisma.announcement.delete({ where: { id } });
  return { success: true };
}
