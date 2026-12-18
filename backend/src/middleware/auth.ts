import type { RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { forbidden, unauthorized } from '../utils/errors';

export const SESSION_COOKIE = 'susms_session';

interface TokenPayload {
  sub: string;
  ver: number;
}

export const signToken = (userId: number, tokenVersion: number) =>
  jwt.sign({ ver: tokenVersion }, env.JWT_SECRET, {
    subject: String(userId),
    algorithm: 'HS256',
    expiresIn: Math.round(env.JWT_EXPIRES_HOURS * 3600),
  });

/** Verifies the JWT, then reloads the account so role and status changes apply immediately. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string') throw unauthorized();
  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as unknown as TokenPayload;
  } catch {
    throw unauthorized('Your session has expired. Please sign in again');
  }
  const user = await prisma.user.findUnique({
    where: { id: Number(payload.sub) },
    include: { student: { select: { id: true } }, teacher: { select: { id: true } } },
  });
  if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.ver) {
    throw unauthorized('Your session has expired. Please sign in again');
  }
  req.user = {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    studentId: user.student?.id ?? null,
    teacherId: user.teacher?.id ?? null,
  };
  next();
};

export const authorize =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };

/**
 * Cross-site forms cannot set a custom header, so requiring one on every write
 * blocks request forgery in addition to the SameSite cookie.
 */
export const requireAppHeader: RequestHandler = (req, _res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.get('X-Requested-With')) {
    throw forbidden('The X-Requested-With header is required');
  }
  next();
};
