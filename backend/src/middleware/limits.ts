import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { env } from '../config/env';

const tooMany = { error: { message: 'Too many attempts. Please wait a few minutes and try again' } };

/** Counts failed sign-ins only, so normal use is never blocked. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany,
});

export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany,
});

export const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: env.NODE_ENV === 'test' ? 100_000 : 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany,
});

export const uploadOne = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 20 },
}).single('file');
