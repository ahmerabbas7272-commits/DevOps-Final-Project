import { Router } from 'express';
import * as assignment from '../controllers/assignment.controller';
import * as c from '../controllers/records.controller';
import { authorize } from '../middleware/auth';
import { uploadOne } from '../middleware/limits';

const admin = authorize('ADMIN');
const staff = authorize('ADMIN', 'TEACHER');
const student = authorize('STUDENT');

export const attendanceRoutes = Router()
  .get('/sheet', staff, c.getSheet)
  .put('/sheet', staff, c.saveSheet)
  .get('/history', staff, c.attendanceHistory)
  .get('/overview', c.attendanceOverview)
  .get('/mine', student, c.myAttendance);

export const feeRoutes = Router()
  .use(authorize('ADMIN', 'STUDENT'))
  .get('/structures', admin, c.listStructures)
  .post('/structures', admin, c.createStructure)
  .patch('/structures/:id', admin, c.updateStructure)
  .delete('/structures/:id', admin, c.deleteStructure)
  .post('/structures/:id/generate', admin, c.generateFees)
  .post('/reminders', admin, c.sendReminders)
  .get('/payments', c.listPayments)
  .get('/', c.listFees)
  .get('/:id', c.getFee)
  .post('/', admin, c.createFee)
  .patch('/:id', admin, c.updateFee)
  .delete('/:id', admin, c.deleteFee)
  .post('/:id/payments', admin, c.recordPayment);

export const examRoutes = Router()
  .get('/', c.listExams)
  .get('/my-results', student, c.myResults)
  .get('/performance', staff, c.performance)
  .get('/:id', staff, c.getExam)
  .post('/', staff, c.createExam)
  .patch('/:id', staff, c.updateExam)
  .delete('/:id', staff, c.deleteExam)
  .put('/:id/results', staff, c.saveResults)
  .post('/:id/publish', staff, c.publishResults)
  .post('/:id/withdraw', staff, c.withdrawResults);

export const assignmentRoutes = Router()
  .get('/', assignment.list)
  .get('/:id', assignment.get)
  .get('/:id/attachment', assignment.downloadAttachment)
  .post('/', staff, uploadOne, assignment.create)
  .patch('/:id', staff, uploadOne, assignment.update)
  .delete('/:id', staff, assignment.remove)
  .post('/:id/submission', student, uploadOne, assignment.submit)
  .get('/submissions/:id/file', assignment.downloadSubmission)
  .put('/submissions/:id/grade', staff, assignment.grade);
