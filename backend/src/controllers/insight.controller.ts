import type { RequestHandler } from 'express';
import * as dashboards from '../services/dashboard.service';
import * as notifications from '../services/notification.service';
import * as reports from '../services/report.service';
import { toCsv } from '../utils/csv';
import { localDate } from '../utils/dates';
import { currentUser, idParam, noContent, ok, okPage } from '../utils/http';
import * as v from '../validators';
import { actorOf } from './actor';

/** One address for every role; the content depends on who is signed in. */
export const dashboard: RequestHandler = async (req, res) => {
  const user = currentUser(req);
  if (user.role === 'ADMIN') return void ok(res, await dashboards.adminDashboard());
  if (user.role === 'TEACHER') return void ok(res, await dashboards.teacherDashboard(user));
  ok(res, await dashboards.studentDashboard(user));
};

// ---------- Notifications ----------
export const listNotifications: RequestHandler = async (req, res) => {
  okPage(res, await notifications.listNotifications(currentUser(req).id, v.notificationQuery.parse(req.query)));
};
export const unreadCount: RequestHandler = async (req, res) => {
  ok(res, { unread: await notifications.unreadCount(currentUser(req).id) });
};
export const markRead: RequestHandler = async (req, res) => {
  await notifications.setRead(currentUser(req).id, idParam(req), true);
  noContent(res);
};
export const markUnread: RequestHandler = async (req, res) => {
  await notifications.setRead(currentUser(req).id, idParam(req), false);
  noContent(res);
};
export const markAllRead: RequestHandler = async (req, res) => {
  await notifications.readAll(currentUser(req).id);
  noContent(res);
};
export const deleteNotification: RequestHandler = async (req, res) => {
  await notifications.deleteNotification(currentUser(req).id, idParam(req));
  noContent(res);
};
export const listAnnouncements: RequestHandler = async (req, res) => {
  okPage(res, await notifications.listAnnouncements(currentUser(req), v.notificationQuery.parse(req.query)));
};
export const createAnnouncement: RequestHandler = async (req, res) => {
  ok(res, await notifications.createAnnouncement(currentUser(req), actorOf(req), v.announcementBody.parse(req.body)), 201);
};
export const deleteAnnouncement: RequestHandler = async (req, res) => {
  await notifications.deleteAnnouncement(currentUser(req), actorOf(req), idParam(req));
  noContent(res);
};

// ---------- Reports ----------
export const report: RequestHandler = async (req, res) => {
  const type = v.reportType.parse(req.params.type);
  const { format, ...filters } = v.reportQuery.parse(req.query);
  const result = await reports.buildReport(type, filters);
  if (format === 'csv') {
    res.type('text/csv').attachment(`${type}-report-${localDate()}.csv`).send(toCsv(result.columns, result.rows));
    return;
  }
  ok(res, result);
};
export const auditLogs: RequestHandler = async (req, res) => {
  okPage(res, await reports.listAuditLogs(v.auditQuery.parse(req.query)));
};
