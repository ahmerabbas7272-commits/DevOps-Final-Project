import { Router } from 'express';
import * as c from '../controllers/people.controller';
import { authorize } from '../middleware/auth';

const admin = authorize('ADMIN');
const staff = authorize('ADMIN', 'TEACHER');

// Teachers see only students in their own courses; the service applies that scope.
export const studentRoutes = Router()
  .get('/', staff, c.listStudents)
  .get('/:id', staff, c.getStudent)
  .post('/', admin, c.createStudent)
  .patch('/:id', admin, c.updateStudent)
  .delete('/:id', admin, c.deleteStudent)
  .post('/:id/reset-password', admin, c.resetStudentPassword);

export const teacherRoutes = Router()
  .use(admin)
  .get('/', c.listTeachers)
  .get('/:id', c.getTeacher)
  .post('/', c.createTeacher)
  .patch('/:id', c.updateTeacher)
  .put('/:id/courses', c.setTeacherCourses)
  .delete('/:id', c.deleteTeacher)
  .post('/:id/reset-password', c.resetTeacherPassword);
