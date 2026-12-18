import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { ApiError, notFound } from '../utils/errors';

export const notFoundHandler: RequestHandler = () => {
  throw notFound('That address');
};

const fromPrisma = (error: Prisma.PrismaClientKnownRequestError): ApiError | null => {
  switch (error.code) {
    case 'P2002': {
      const target = String(error.meta?.target ?? '');
      if (target.includes('email')) {
        return new ApiError(409, 'That email address is already in use', { email: 'Already in use' });
      }
      if (target.includes('code')) return new ApiError(409, 'That code is already in use', { code: 'Already in use' });
      if (target.includes('name')) return new ApiError(409, 'That name is already in use', { name: 'Already in use' });
      return new ApiError(409, 'A matching record already exists');
    }
    case 'P2003':
      return new ApiError(409, 'This record is linked to others, or refers to one that does not exist');
    case 'P2025':
      return new ApiError(404, 'That record was not found');
    case 'P2034':
      return new ApiError(409, 'Someone else changed this at the same time. Please try again');
    default:
      return null;
  }
};

const toApiError = (error: unknown): ApiError | null => {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
    return new ApiError(400, 'Please check the highlighted fields', fields);
  }
  if (error instanceof MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return new ApiError(tooLarge ? 413 : 400, tooLarge ? `Files can be at most ${env.MAX_UPLOAD_MB} MB` : error.message);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) return fromPrisma(error);
  // body-parser errors carry a 4xx status
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new ApiError(status, 'The request could not be read');
  }
  return null;
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const known = toApiError(error);
  if (!known) console.error(`${req.method} ${req.path} failed:`, error);
  const { status, message, fields } = known ?? new ApiError(500, 'Something went wrong. Please try again');
  res.status(status).json({ error: { message, ...(fields && { fields }) } });
};
