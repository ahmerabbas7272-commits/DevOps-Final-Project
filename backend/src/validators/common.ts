import { z } from 'zod';
import { asDateColumn, isoDay } from '../utils/dates';

export const id = z.coerce.number({ invalid_type_error: 'Choose an option' }).int().positive('Choose an option');

export const text = (label: string, max: number, min = 1) =>
  z
    .string({ required_error: `${label} is required` })
    .trim()
    .min(min, min > 1 ? `${label} must be at least ${min} characters` : `${label} is required`)
    .max(max, `${label} can be at most ${max} characters`);

/** Optional text; an empty string clears the value. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .nullish()
    .transform((v) => (v === undefined ? undefined : v || null));

export const email = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(190);

export const phone = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v === undefined ? undefined : v || null))
  .refine((v) => !v || /^\+?[\d\s()-]{7,20}$/.test(v), 'Enter a valid phone number');

export const password = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Use at least 8 characters')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Use at most 72 characters')
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v), 'Include upper and lower case letters and a number');

export const day = z
  .string({ required_error: 'Date is required' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date')
  // Date rolls 31 February over to March, so check that the date survives a round trip.
  .refine((v) => {
    const date = asDateColumn(v);
    return !Number.isNaN(date.getTime()) && isoDay(date) === v;
  }, 'Enter a valid date')
  .transform(asDateColumn)
  .refine((d) => d.getUTCFullYear() >= 1950 && d.getUTCFullYear() <= 2100, 'Enter a valid date');

export const instant = z
  .string({ required_error: 'Date and time are required' })
  .datetime({ offset: true, message: 'Enter a valid date and time' })
  .transform((v) => new Date(v));

export const semester = z.coerce
  .number({ invalid_type_error: 'Semester is required' })
  .int('Use a whole number')
  .min(1, 'Semester starts at 1')
  .max(12, 'Semester can be at most 12');

export const money = z.coerce
  .number({ invalid_type_error: 'Enter an amount' })
  .positive('Enter an amount above zero')
  .max(99_999_999, 'That amount is too large')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most two decimal places');

export const status = z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']);

/** Treats empty query values as absent, as sent by cleared filters. */
export const query = <T extends z.ZodRawShape>(shape: T) =>
  z.preprocess(
    (raw) => Object.fromEntries(Object.entries((raw ?? {}) as object).filter(([, v]) => v !== '')),
    z.object(shape),
  );

export const paging = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(10),
  search: z.string().trim().max(100).optional(),
};

export const range = {
  from: day.optional(),
  to: day.optional(),
};

export const checkRange = (v: { from?: Date; to?: Date }, ctx: z.RefinementCtx) => {
  if (v.from && v.to && isoDay(v.from) > isoDay(v.to)) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'The end date must not be before the start date' });
  }
};
