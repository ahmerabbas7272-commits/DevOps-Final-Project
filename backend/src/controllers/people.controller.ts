import type { RequestHandler } from 'express';
import * as students from '../services/student.service';
import * as teachers from '../services/teacher.service';
import { currentUser, idParam, noContent, ok, okPage } from '../utils/http';
import * as v from '../validators';
import { actorOf } from './actor';

// ---------- Students ----------
export const listStudents: RequestHandler = async (req, res) => {
  okPage(res, await students.listStudents(currentUser(req), v.studentQuery.parse(req.query)));
};
export const getStudent: RequestHandler = async (req, res) => {
  ok(res, await students.getStudent(currentUser(req), idParam(req)));
};
export const createStudent: RequestHandler = async (req, res) => {
  ok(res, await students.createStudent(currentUser(req), actorOf(req), v.studentBody.parse(req.body)), 201);
};
export const updateStudent: RequestHandler = async (req, res) => {
  ok(res, await students.updateStudent(currentUser(req), actorOf(req), idParam(req), v.studentUpdate.parse(req.body)));
};
export const deleteStudent: RequestHandler = async (req, res) => {
  await students.deleteStudent(actorOf(req), idParam(req));
  noContent(res);
};
export const resetStudentPassword: RequestHandler = async (req, res) => {
  ok(res, await students.resetStudentPassword(actorOf(req), idParam(req)));
};

// ---------- Teachers ----------
export const listTeachers: RequestHandler = async (req, res) => {
  okPage(res, await teachers.listTeachers(v.teacherQuery.parse(req.query)));
};
export const getTeacher: RequestHandler = async (req, res) => {
  ok(res, await teachers.getTeacher(idParam(req)));
};
export const createTeacher: RequestHandler = async (req, res) => {
  ok(res, await teachers.createTeacher(actorOf(req), v.teacherBody.parse(req.body)), 201);
};
export const updateTeacher: RequestHandler = async (req, res) => {
  ok(res, await teachers.updateTeacher(actorOf(req), idParam(req), v.teacherUpdate.parse(req.body)));
};
export const setTeacherCourses: RequestHandler = async (req, res) => {
  ok(res, await teachers.setTeacherCourses(actorOf(req), idParam(req), v.courseIdsBody.parse(req.body).courseIds));
};
export const deleteTeacher: RequestHandler = async (req, res) => {
  await teachers.deleteTeacher(actorOf(req), idParam(req));
  noContent(res);
};
export const resetTeacherPassword: RequestHandler = async (req, res) => {
  ok(res, await teachers.resetTeacherPassword(actorOf(req), idParam(req)));
};
