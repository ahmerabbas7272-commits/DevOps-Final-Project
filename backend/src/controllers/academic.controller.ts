import type { RequestHandler } from 'express';
import * as courses from '../services/course.service';
import * as departments from '../services/department.service';
import * as timetable from '../services/timetable.service';
import { currentUser, idParam, noContent, ok, okPage } from '../utils/http';
import * as v from '../validators';
import { actorOf } from './actor';

// ---------- Departments and programs ----------
export const listDepartments: RequestHandler = async (_req, res) => {
  ok(res, await departments.listDepartments());
};
export const getDepartment: RequestHandler = async (req, res) => {
  ok(res, await departments.getDepartment(idParam(req)));
};
export const createDepartment: RequestHandler = async (req, res) => {
  ok(res, await departments.createDepartment(actorOf(req), v.departmentBody.parse(req.body)), 201);
};
export const updateDepartment: RequestHandler = async (req, res) => {
  ok(res, await departments.updateDepartment(actorOf(req), idParam(req), v.departmentUpdate.parse(req.body)));
};
export const deleteDepartment: RequestHandler = async (req, res) => {
  await departments.deleteDepartment(actorOf(req), idParam(req));
  noContent(res);
};
export const assignStudents: RequestHandler = async (req, res) => {
  ok(res, await departments.assignStudents(actorOf(req), idParam(req), v.moveStudentsBody.parse(req.body)));
};
export const assignTeachers: RequestHandler = async (req, res) => {
  ok(res, await departments.assignTeachers(actorOf(req), idParam(req), v.moveTeachersBody.parse(req.body).teacherIds));
};
export const createProgram: RequestHandler = async (req, res) => {
  ok(res, await departments.createProgram(actorOf(req), v.programBody.parse(req.body)), 201);
};
export const updateProgram: RequestHandler = async (req, res) => {
  ok(res, await departments.updateProgram(actorOf(req), idParam(req), v.programUpdate.parse(req.body)));
};
export const deleteProgram: RequestHandler = async (req, res) => {
  await departments.deleteProgram(actorOf(req), idParam(req));
  noContent(res);
};

// ---------- Courses ----------
export const lookups: RequestHandler = async (req, res) => {
  ok(res, await courses.lookups(currentUser(req)));
};
export const listCourses: RequestHandler = async (req, res) => {
  okPage(res, await courses.listCourses(currentUser(req), v.courseQuery.parse(req.query)));
};
export const getCourse: RequestHandler = async (req, res) => {
  ok(res, await courses.getCourse(currentUser(req), idParam(req)));
};
export const createCourse: RequestHandler = async (req, res) => {
  ok(res, await courses.createCourse(currentUser(req), actorOf(req), v.courseBody.parse(req.body)), 201);
};
export const updateCourse: RequestHandler = async (req, res) => {
  ok(res, await courses.updateCourse(currentUser(req), actorOf(req), idParam(req), v.courseUpdate.parse(req.body)));
};
export const deleteCourse: RequestHandler = async (req, res) => {
  await courses.deleteCourse(actorOf(req), idParam(req));
  noContent(res);
};
export const enrollStudents: RequestHandler = async (req, res) => {
  ok(res, await courses.enrollStudents(actorOf(req), idParam(req), v.studentIdsBody.parse(req.body).studentIds), 201);
};
export const dropStudent: RequestHandler = async (req, res) => {
  await courses.dropStudent(actorOf(req), idParam(req), idParam(req, 'studentId'));
  noContent(res);
};

// ---------- Timetable ----------
export const listTimetable: RequestHandler = async (req, res) => {
  ok(res, await timetable.listTimetable(currentUser(req), v.timetableQuery.parse(req.query)));
};
export const createSlot: RequestHandler = async (req, res) => {
  ok(res, await timetable.createSlot(actorOf(req), v.timetableBody.parse(req.body)), 201);
};
export const updateSlot: RequestHandler = async (req, res) => {
  ok(res, await timetable.updateSlot(actorOf(req), idParam(req), v.timetableBody.parse(req.body)));
};
export const deleteSlot: RequestHandler = async (req, res) => {
  await timetable.deleteSlot(actorOf(req), idParam(req));
  noContent(res);
};
