import { Router } from 'express';
import * as c from '../controllers/academic.controller';
import { authorize } from '../middleware/auth';

const admin = authorize('ADMIN');

export const departmentRoutes = Router()
  .use(admin)
  .get('/', c.listDepartments)
  .get('/:id', c.getDepartment)
  .post('/', c.createDepartment)
  .patch('/:id', c.updateDepartment)
  .delete('/:id', c.deleteDepartment)
  .post('/:id/students', c.assignStudents)
  .post('/:id/teachers', c.assignTeachers);

export const programRoutes = Router()
  .use(admin)
  .post('/', c.createProgram)
  .patch('/:id', c.updateProgram)
  .delete('/:id', c.deleteProgram);

// Everyone may read courses; the service limits teachers and students to their own.
export const courseRoutes = Router()
  .get('/', c.listCourses)
  .get('/:id', c.getCourse)
  .post('/', admin, c.createCourse)
  .patch('/:id', admin, c.updateCourse)
  .delete('/:id', admin, c.deleteCourse)
  .post('/:id/enrollments', admin, c.enrollStudents)
  .delete('/:id/enrollments/:studentId', admin, c.dropStudent);

export const timetableRoutes = Router()
  .get('/', c.listTimetable)
  .post('/', admin, c.createSlot)
  .put('/:id', admin, c.updateSlot)
  .delete('/:id', admin, c.deleteSlot);
