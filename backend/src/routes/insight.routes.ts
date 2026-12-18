import { Router } from 'express';
import * as c from '../controllers/insight.controller';
import { authorize } from '../middleware/auth';

const admin = authorize('ADMIN');
const staff = authorize('ADMIN', 'TEACHER');

export const notificationRoutes = Router()
  .get('/', c.listNotifications)
  .get('/unread-count', c.unreadCount)
  .post('/read-all', c.markAllRead)
  .post('/:id/read', c.markRead)
  .post('/:id/unread', c.markUnread)
  .delete('/:id', c.deleteNotification);

export const announcementRoutes = Router()
  .use(staff)
  .get('/', c.listAnnouncements)
  .post('/', c.createAnnouncement)
  .delete('/:id', c.deleteAnnouncement);

export const reportRoutes = Router().use(admin).get('/:type', c.report);
export const auditRoutes = Router().use(admin).get('/', c.auditLogs);
