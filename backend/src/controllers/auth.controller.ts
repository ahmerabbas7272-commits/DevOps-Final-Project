import type { CookieOptions, RequestHandler } from 'express';
import { env } from '../config/env';
import { SESSION_COOKIE } from '../middleware/auth';
import * as auth from '../services/auth.service';
import { currentUser, noContent, ok } from '../utils/http';
import * as v from '../validators';
import { actorOf } from './actor';

const cookieOptions: CookieOptions = { httpOnly: true, sameSite: 'strict', secure: env.COOKIE_SECURE, path: '/api' };
const session = { ...cookieOptions, maxAge: env.JWT_EXPIRES_HOURS * 3_600_000 };

export const login: RequestHandler = async (req, res) => {
  const { userId, token } = await auth.login(v.loginBody.parse(req.body), req.ip);
  res.cookie(SESSION_COOKIE, token, session);
  ok(res, await auth.getProfile(userId));
};

export const logout: RequestHandler = (_req, res) => {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
  noContent(res);
};

export const forgotPassword: RequestHandler = async (req, res) => {
  await auth.requestPasswordReset(v.forgotPasswordBody.parse(req.body).email, req.ip);
  ok(res, { message: 'If that account exists, a reset link has been issued' });
};

export const resetPassword: RequestHandler = async (req, res) => {
  await auth.resetPassword(v.resetPasswordBody.parse(req.body), req.ip);
  noContent(res);
};

export const changePassword: RequestHandler = async (req, res) => {
  const token = await auth.changePassword(actorOf(req), v.changePasswordBody.parse(req.body));
  res.cookie(SESSION_COOKIE, token, session);
  noContent(res);
};

export const profile: RequestHandler = async (req, res) => {
  ok(res, await auth.getProfile(currentUser(req).id));
};

export const updateProfile: RequestHandler = async (req, res) => {
  ok(res, await auth.updateProfile(actorOf(req), v.profileBody.parse(req.body)));
};
