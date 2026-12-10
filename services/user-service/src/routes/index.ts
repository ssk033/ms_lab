import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import * as controller from '../controllers/userController';

export const router = Router();

router.post('/auth/login', asyncHandler(controller.login));
router.post('/auth/register', asyncHandler(controller.register));
router.post('/auth/logout', asyncHandler(controller.logout));
router.get('/users/analytics/summary', asyncHandler(controller.analytics));
router.get('/activity', asyncHandler(controller.activity));
router.get('/users', asyncHandler(controller.list));
router.post('/users', asyncHandler(controller.create));
router.get('/users/:id', asyncHandler(controller.getById));
router.patch('/users/:id', asyncHandler(controller.update));
router.delete('/users/:id', asyncHandler(controller.remove));
