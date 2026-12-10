import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import * as controller from '../controllers/studentController';

export const router = Router();

router.get('/departments', asyncHandler(controller.departments));
router.get('/students/analytics/enrollment', asyncHandler(controller.analytics));
router.get('/students/me/dashboard', asyncHandler(controller.dashboard));
router.get('/students/me', asyncHandler(controller.me));
router.get('/students', asyncHandler(controller.list));
router.post('/students', asyncHandler(controller.create));
router.get('/students/:id', asyncHandler(controller.getById));
router.patch('/students/:id', asyncHandler(controller.update));
router.post('/enrollments', asyncHandler(controller.enroll));
router.delete('/enrollments', asyncHandler(controller.unenroll));
