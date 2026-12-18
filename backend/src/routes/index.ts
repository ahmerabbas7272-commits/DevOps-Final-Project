import { Router } from 'express';
import { lookups } from '../controllers/academic.controller';
import { dashboard } from '../controllers/insight.controller';
import { authenticate } from '../middleware/auth';
import { courseRoutes, departmentRoutes, programRoutes, timetableRoutes } from './academic.routes';
import { authRoutes } from './auth.routes';
import { announcementRoutes, auditRoutes, notificationRoutes, reportRoutes } from './insight.routes';
import { studentRoutes, teacherRoutes } from './people.routes';
import { assignmentRoutes, attendanceRoutes, examRoutes, feeRoutes } from './records.routes';

export const apiRoutes = Router()
  .use('/auth', authRoutes)
  // Everything below requires a signed-in user.
  .use(authenticate)
  .get('/dashboard', dashboard)
  .get('/lookups', lookups)
  .use('/students', studentRoutes)
  .use('/teachers', teacherRoutes)
  .use('/departments', departmentRoutes)
  .use('/programs', programRoutes)
  .use('/courses', courseRoutes)
  .use('/timetable', timetableRoutes)
  .use('/attendance', attendanceRoutes)
  .use('/fees', feeRoutes)
  .use('/exams', examRoutes)
  .use('/assignments', assignmentRoutes)
  .use('/notifications', notificationRoutes)
  .use('/announcements', announcementRoutes)
  .use('/reports', reportRoutes)
  .use('/audit-logs', auditRoutes);
