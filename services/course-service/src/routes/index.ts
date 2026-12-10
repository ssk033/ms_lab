import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import * as controller from '../controllers/courseController';

export const router = Router();

router.get('/analytics/summary', asyncHandler(controller.analytics));
router.get('/faculty/me/summary', asyncHandler(controller.facultySummary));
router.get('/courses/me', asyncHandler(controller.mine));
router.get('/timetable/me', asyncHandler(controller.myTimetable));
router.get('/timetable', asyncHandler(controller.timetable));
router.post('/timetable', asyncHandler(controller.createTimetable));
router.delete('/timetable/:id', asyncHandler(controller.deleteTimetable));
router.get('/courses', asyncHandler(controller.list));
router.post('/courses', asyncHandler(controller.create));
router.get('/courses/:id/students', asyncHandler(controller.students));
router.post('/courses/:id/assignments', asyncHandler(controller.assign));
router.get('/courses/:id', asyncHandler(controller.getById));
router.patch('/courses/:id', asyncHandler(controller.update));
router.delete('/courses/:id', asyncHandler(controller.remove));
router.post('/enrollments', asyncHandler(controller.enroll));
router.delete('/enrollments', asyncHandler(controller.unenroll));
