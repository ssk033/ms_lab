import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import * as controller from '../controllers/complaintController';

export const router = Router();

router.get('/complaints/summary', asyncHandler(controller.summary));
router.get('/complaints', asyncHandler(controller.list));
router.post('/complaints', asyncHandler(controller.create));
router.get('/complaints/:id', asyncHandler(controller.getById));
router.patch('/complaints/:id', asyncHandler(controller.update));
router.post('/complaints/:id/comments', asyncHandler(controller.comment));
