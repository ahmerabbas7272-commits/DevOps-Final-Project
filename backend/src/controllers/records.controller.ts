import type { RequestHandler } from 'express';
import * as attendance from '../services/attendance.service';
import * as exams from '../services/exam.service';
import * as fees from '../services/fee.service';
import { currentUser, idParam, noContent, ok, okPage } from '../utils/http';
import * as v from '../validators';
import { actorOf } from './actor';

// ---------- Attendance ----------
export const getSheet: RequestHandler = async (req, res) => {
  ok(res, await attendance.getSheet(currentUser(req), v.sheetQuery.parse(req.query)));
};
export const saveSheet: RequestHandler = async (req, res) => {
  ok(res, await attendance.saveSheet(currentUser(req), actorOf(req), v.sheetBody.parse(req.body)));
};
export const attendanceHistory: RequestHandler = async (req, res) => {
  okPage(res, await attendance.history(currentUser(req), v.attendanceQuery.parse(req.query)));
};
export const attendanceOverview: RequestHandler = async (req, res) => {
  ok(res, await attendance.overview(currentUser(req), v.attendanceQuery.parse(req.query)));
};
export const myAttendance: RequestHandler = async (req, res) => {
  okPage(res, await attendance.myRecords(currentUser(req), v.attendanceQuery.parse(req.query)));
};

// ---------- Fees ----------
export const listStructures: RequestHandler = async (_req, res) => {
  ok(res, await fees.listStructures());
};
export const createStructure: RequestHandler = async (req, res) => {
  ok(res, await fees.createStructure(actorOf(req), v.feeStructureBody.parse(req.body)), 201);
};
export const updateStructure: RequestHandler = async (req, res) => {
  ok(res, await fees.updateStructure(actorOf(req), idParam(req), v.feeStructureUpdate.parse(req.body)));
};
export const deleteStructure: RequestHandler = async (req, res) => {
  await fees.deleteStructure(actorOf(req), idParam(req));
  noContent(res);
};
export const generateFees: RequestHandler = async (req, res) => {
  ok(res, await fees.generateFromStructure(actorOf(req), idParam(req), v.generateFeesBody.parse(req.body)), 201);
};
export const listFees: RequestHandler = async (req, res) => {
  okPage(res, await fees.listFees(currentUser(req), v.feeQuery.parse(req.query)));
};
export const getFee: RequestHandler = async (req, res) => {
  ok(res, await fees.getFee(currentUser(req), idParam(req)));
};
export const createFee: RequestHandler = async (req, res) => {
  ok(res, await fees.createFee(currentUser(req), actorOf(req), v.feeRecordBody.parse(req.body)), 201);
};
export const updateFee: RequestHandler = async (req, res) => {
  ok(res, await fees.updateFee(currentUser(req), actorOf(req), idParam(req), v.feeRecordUpdate.parse(req.body)));
};
export const deleteFee: RequestHandler = async (req, res) => {
  await fees.deleteFee(actorOf(req), idParam(req));
  noContent(res);
};
export const recordPayment: RequestHandler = async (req, res) => {
  ok(res, await fees.recordPayment(currentUser(req), actorOf(req), idParam(req), v.paymentBody.parse(req.body)), 201);
};
export const listPayments: RequestHandler = async (req, res) => {
  okPage(res, await fees.listPayments(currentUser(req), v.paymentQuery.parse(req.query)));
};
export const sendReminders: RequestHandler = async (req, res) => {
  ok(res, await fees.sendReminders(actorOf(req), v.remindersBody.parse(req.body ?? {}).feeRecordIds));
};

// ---------- Examinations ----------
export const listExams: RequestHandler = async (req, res) => {
  okPage(res, await exams.listExams(currentUser(req), v.examQuery.parse(req.query)));
};
export const getExam: RequestHandler = async (req, res) => {
  ok(res, await exams.getExam(currentUser(req), idParam(req)));
};
export const createExam: RequestHandler = async (req, res) => {
  ok(res, await exams.createExam(currentUser(req), actorOf(req), v.examBody.parse(req.body)), 201);
};
export const updateExam: RequestHandler = async (req, res) => {
  ok(res, await exams.updateExam(currentUser(req), actorOf(req), idParam(req), v.examUpdate.parse(req.body)));
};
export const deleteExam: RequestHandler = async (req, res) => {
  await exams.deleteExam(currentUser(req), actorOf(req), idParam(req));
  noContent(res);
};
export const saveResults: RequestHandler = async (req, res) => {
  ok(res, await exams.saveResults(currentUser(req), actorOf(req), idParam(req), v.resultsBody.parse(req.body)));
};
export const publishResults: RequestHandler = async (req, res) => {
  ok(res, await exams.setPublished(currentUser(req), actorOf(req), idParam(req), true));
};
export const withdrawResults: RequestHandler = async (req, res) => {
  ok(res, await exams.setPublished(currentUser(req), actorOf(req), idParam(req), false));
};
export const myResults: RequestHandler = async (req, res) => {
  ok(res, await exams.myResults(currentUser(req)));
};
export const performance: RequestHandler = async (req, res) => {
  ok(res, await exams.performance(currentUser(req), v.examQuery.parse(req.query).courseId));
};
