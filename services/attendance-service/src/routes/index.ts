import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import * as controller from '../controllers/attendanceController';

export const router = Router();

router.get('/internal/attendance/:studentId/summary', asyncHandler(controller.internalSummary));
router.get('/attendance/me', asyncHandler(controller.mine));
router.get('/attendance/analytics/overview', asyncHandler(controller.analytics));
router.get('/attendance/faculty/summary', asyncHandler(controller.facultySummary));
router.get('/attendance/sessions', asyncHandler(controller.sessions));
router.post('/attendance/sessions', asyncHandler(controller.mark));
router.patch('/attendance/records/:id', asyncHandler(controller.updateRecord));
router.get('/attendance/students/:studentId', asyncHandler(controller.forStudent));
