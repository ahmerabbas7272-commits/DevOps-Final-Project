import type { Request, Response } from 'express';
import { z } from 'zod';
import type { AuthUser } from '../types';
import { unauthorized } from './errors';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Page<T> {
  data: T[];
  meta: PageMeta;
}

export interface PageInput {
  page: number;
  pageSize: number;
}

export const skipTake = (p: PageInput) => ({ skip: (p.page - 1) * p.pageSize, take: p.pageSize });

export const toPage = <T>(data: T[], total: number, p: PageInput): Page<T> => ({
  data,
  meta: { page: p.page, pageSize: p.pageSize, total, totalPages: Math.max(1, Math.ceil(total / p.pageSize)) },
});

export const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ data });
export const okPage = (res: Response, page: Page<unknown>) => res.json(page);
export const noContent = (res: Response) => res.status(204).end();

const idSchema = z.coerce.number().int().positive();
export const idParam = (req: Request, name = 'id') => idSchema.parse(req.params[name]);

export const currentUser = (req: Request): AuthUser => {
  if (!req.user) throw unauthorized();
  return req.user;
};
