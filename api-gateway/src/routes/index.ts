import { NextFunction, Request, Response, Router } from 'express';
import { allow } from '../middleware/auth';
import { config } from '../config';
import { forward } from '../services/proxy';
import * as app from '../services/orchestrate';
import { systemHealth } from '../services/health';

export const router = Router();
const everyone = allow('ADMIN', 'FACULTY', 'STUDENT');

function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

router.post('/auth/login', asyncRoute(app.login));
router.post('/auth/register', asyncRoute(app.register));
router.post('/auth/logout', everyone, asyncRoute(app.logout));
router.get('/auth/me', everyone, asyncRoute(app.me));

router.get('/students/me/dashboard', allow('STUDENT'), (req, res) => forward(req, res, config.urls.student, '/students/me/dashboard'));
router.get('/students/me', allow('STUDENT'), (req, res) => forward(req, res, config.urls.student, '/students/me'));
router.get('/students', allow('ADMIN', 'FACULTY'), (req, res) => forward(req, res, config.urls.student, '/students'));
router.get('/students/:id', everyone, (req, res) => forward(req, res, config.urls.student, `/students/${req.params.id}`));
router.patch('/students/:id', allow('ADMIN', 'STUDENT'), (req, res) => forward(req, res, config.urls.student, `/students/${req.params.id}`));
router.get('/departments', everyone, (req, res) => forward(req, res, config.urls.student, '/departments'));
router.post('/admin/students', allow('ADMIN'), asyncRoute(app.createStudent));
router.post('/admin/faculty', allow('ADMIN'), asyncRoute(app.createFaculty));
router.patch('/faculty/:id', allow('ADMIN'), (req, res) => forward(req, res, config.urls.user, `/users/${req.params.id}`));
router.get('/faculty', allow('ADMIN', 'FACULTY'), (req, res) => forward(req, res, config.urls.user, '/users'));

router.get('/attendance/me', allow('STUDENT'), (req, res) => forward(req, res, config.urls.attendance, '/attendance/me'));
router.get('/attendance/analytics', allow('ADMIN', 'FACULTY'), (req, res) => forward(req, res, config.urls.attendance, '/attendance/analytics/overview'));
router.get('/attendance/faculty/summary', allow('FACULTY', 'ADMIN'), (req, res) => forward(req, res, config.urls.attendance, '/attendance/faculty/summary'));
router.get('/attendance/sessions', allow('FACULTY', 'ADMIN'), (req, res) => forward(req, res, config.urls.attendance, '/attendance/sessions'));
router.post('/attendance/sessions', allow('FACULTY', 'ADMIN'), (req, res) => forward(req, res, config.urls.attendance, '/attendance/sessions'));
router.patch('/attendance/records/:id', allow('FACULTY', 'ADMIN'), (req, res) => forward(req, res, config.urls.attendance, `/attendance/records/${req.params.id}`));
router.get('/attendance/students/:studentId', everyone, (req, res) => forward(req, res, config.urls.attendance, `/attendance/students/${req.params.studentId}`));

router.get('/courses/me', everyone, (req, res) => forward(req, res, config.urls.course, '/courses/me'));
router.get('/courses', everyone, (req, res) => forward(req, res, config.urls.course, '/courses'));
router.post('/courses', allow('ADMIN'), (req, res) => forward(req, res, config.urls.course, '/courses'));
router.get('/courses/:id/students', allow('ADMIN', 'FACULTY'), (req, res) => forward(req, res, config.urls.course, `/courses/${req.params.id}/students`));
router.post('/courses/:id/assignments', allow('ADMIN'), (req, res) => forward(req, res, config.urls.course, `/courses/${req.params.id}/assignments`));
router.get('/courses/:id', everyone, (req, res) => forward(req, res, config.urls.course, `/courses/${req.params.id}`));
router.patch('/courses/:id', allow('ADMIN'), (req, res) => forward(req, res, config.urls.course, `/courses/${req.params.id}`));
router.delete('/courses/:id', allow('ADMIN'), (req, res) => forward(req, res, config.urls.course, `/courses/${req.params.id}`));
router.get('/timetable/me', everyone, (req, res) => forward(req, res, config.urls.course, '/timetable/me'));
router.get('/timetable', allow('ADMIN', 'FACULTY'), (req, res) => forward(req, res, config.urls.course, '/timetable'));
router.post('/timetable', allow('ADMIN'), (req, res) => forward(req, res, config.urls.course, '/timetable'));
router.delete('/timetable/:id', allow('ADMIN'), (req, res) => forward(req, res, config.urls.course, `/timetable/${req.params.id}`));
router.post('/admin/enrollments', allow('ADMIN'), asyncRoute(app.enroll));

router.get('/fees/me/summary', allow('STUDENT'), (req, res) => forward(req, res, config.urls.fee, '/fees/me/summary'));
router.get('/fees/me', allow('STUDENT'), (req, res) => forward(req, res, config.urls.fee, '/fees/me'));
router.post('/fees/pay', allow('STUDENT'), (req, res) => forward(req, res, config.urls.fee, '/fees/pay'));
router.get('/fees/payments/:id', allow('STUDENT', 'ADMIN'), (req, res) => forward(req, res, config.urls.fee, `/fees/payments/${req.params.id}`));
router.get('/fees/analytics', allow('ADMIN'), (req, res) => forward(req, res, config.urls.fee, '/fees/analytics/collections'));
router.get('/fees/structures', allow('ADMIN'), (req, res) => forward(req, res, config.urls.fee, '/fees/structures'));
router.post('/fees/structures', allow('ADMIN'), (req, res) => forward(req, res, config.urls.fee, '/fees/structures'));
router.patch('/fees/structures/:id', allow('ADMIN'), (req, res) => forward(req, res, config.urls.fee, `/fees/structures/${req.params.id}`));
router.get('/fees', allow('ADMIN'), (req, res) => forward(req, res, config.urls.fee, '/fees'));

router.get('/notifications/unread-count', everyone, (req, res) => forward(req, res, config.urls.notification, '/notifications/unread-count'));
router.get('/notifications', everyone, (req, res) => forward(req, res, config.urls.notification, '/notifications'));
router.patch('/notifications/:id/read', everyone, (req, res) => forward(req, res, config.urls.notification, `/notifications/${req.params.id}`));
router.post('/notifications/read-all', everyone, (req, res) => forward(req, res, config.urls.notification, '/notifications/read-all'));
router.get('/announcements/upcoming', everyone, (req, res) => forward(req, res, config.urls.notification, '/announcements/upcoming'));
router.get('/announcements', everyone, (req, res) => forward(req, res, config.urls.notification, '/announcements'));
router.post('/announcements', allow('ADMIN'), asyncRoute(app.createAnnouncement));
router.delete('/announcements/:id', allow('ADMIN'), (req, res) => forward(req, res, config.urls.notification, `/announcements/${req.params.id}`));

router.get('/complaints/summary', everyone, (req, res) => forward(req, res, config.urls.complaint, '/complaints/summary'));
router.get('/complaints', everyone, (req, res) => forward(req, res, config.urls.complaint, '/complaints'));
router.post('/complaints', allow('STUDENT'), (req, res) => forward(req, res, config.urls.complaint, '/complaints'));
router.get('/complaints/:id', everyone, (req, res) => forward(req, res, config.urls.complaint, `/complaints/${req.params.id}`));
router.patch('/complaints/:id', allow('ADMIN', 'FACULTY'), (req, res) => forward(req, res, config.urls.complaint, `/complaints/${req.params.id}`));
router.post('/complaints/:id/comments', everyone, (req, res) => forward(req, res, config.urls.complaint, `/complaints/${req.params.id}/comments`));

router.get('/admin/overview', allow('ADMIN'), asyncRoute(app.adminOverview));
router.get('/admin/health', allow('ADMIN'), asyncRoute(systemHealth));
router.get('/admin/activity', allow('ADMIN'), (req, res) => forward(req, res, config.urls.user, '/activity'));
router.get('/faculty/overview', allow('FACULTY'), asyncRoute(app.facultyOverview));
router.get('/search', everyone, asyncRoute(app.search));

router.get('/users/:id', allow('ADMIN', 'FACULTY'), (req, res) => forward(req, res, config.urls.user, `/users/${req.params.id}`));
router.patch('/users/:id', everyone, (req, res) => forward(req, res, config.urls.user, `/users/${req.params.id}`));
