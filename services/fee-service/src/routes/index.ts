import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import * as controller from '../controllers/feeController';

export const router = Router();

router.get('/fees/analytics/collections', asyncHandler(controller.analytics));
router.get('/fees/structures', asyncHandler(controller.structures));
router.post('/fees/structures', asyncHandler(controller.createStructure));
router.patch('/fees/structures/:id', asyncHandler(controller.updateStructure));
router.get('/fees/me/summary', asyncHandler(controller.mySummary));
router.get('/fees/me', asyncHandler(controller.mine));
router.get('/fees/payments/:id', asyncHandler(controller.receipt));
router.post('/fees/pay', asyncHandler(controller.pay));
router.get('/fees/students/:studentId', asyncHandler(controller.forStudent));
router.get('/fees', asyncHandler(controller.all));
