import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import * as controller from '../controllers/notificationController';

export const router = Router();

router.get('/notifications/unread-count', asyncHandler(controller.unreadCount));
router.get('/notifications', asyncHandler(controller.list));
router.patch('/notifications/:id/read', asyncHandler(controller.markRead));
router.post('/notifications/read-all', asyncHandler(controller.readAll));
router.get('/announcements/upcoming', asyncHandler(controller.upcoming));
router.get('/announcements', asyncHandler(controller.announcements));
router.post('/announcements', asyncHandler(controller.createAnnouncement));
router.delete('/announcements/:id', asyncHandler(controller.removeAnnouncement));
