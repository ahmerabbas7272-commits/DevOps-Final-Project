import type { RequestHandler, Response } from 'express';
import * as assignments from '../services/assignment.service';
import { notFound } from '../utils/errors';
import { filePath } from '../utils/files';
import { currentUser, idParam, noContent, ok, okPage } from '../utils/http';
import * as v from '../validators';
import { actorOf } from './actor';

/** Always served as a download, never rendered by the browser. */
const sendFile = (res: Response, file: { key: string; name: string }) =>
  new Promise<void>((resolve, reject) => {
    res.download(filePath(file.key), file.name, (error) => {
      if (!error || res.headersSent) return resolve();
      reject((error as NodeJS.ErrnoException).code === 'ENOENT' ? notFound('File') : error);
    });
  });

export const list: RequestHandler = async (req, res) => {
  okPage(res, await assignments.listAssignments(currentUser(req), v.assignmentQuery.parse(req.query)));
};
export const get: RequestHandler = async (req, res) => {
  ok(res, await assignments.getAssignment(currentUser(req), idParam(req)));
};
export const create: RequestHandler = async (req, res) => {
  const input = v.assignmentBody.parse(req.body);
  ok(res, await assignments.createAssignment(currentUser(req), actorOf(req), input, req.file), 201);
};
export const update: RequestHandler = async (req, res) => {
  const input = v.assignmentUpdate.parse(req.body);
  ok(res, await assignments.updateAssignment(currentUser(req), actorOf(req), idParam(req), input, req.file));
};
export const remove: RequestHandler = async (req, res) => {
  await assignments.deleteAssignment(currentUser(req), actorOf(req), idParam(req));
  noContent(res);
};
export const downloadAttachment: RequestHandler = async (req, res) => {
  await sendFile(res, await assignments.getAttachment(currentUser(req), idParam(req)));
};
export const submit: RequestHandler = async (req, res) => {
  const input = v.submissionBody.parse(req.body ?? {});
  ok(res, await assignments.submit(currentUser(req), actorOf(req), idParam(req), input, req.file), 201);
};
export const downloadSubmission: RequestHandler = async (req, res) => {
  await sendFile(res, await assignments.getSubmissionFile(currentUser(req), idParam(req)));
};
export const grade: RequestHandler = async (req, res) => {
  ok(res, await assignments.grade(currentUser(req), actorOf(req), idParam(req), v.gradeBody.parse(req.body)));
};
