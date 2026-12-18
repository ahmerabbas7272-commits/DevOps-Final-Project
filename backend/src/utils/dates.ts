import { DayOfWeek } from '@prisma/client';
import { env } from '../config/env';

const DAY_MS = 86_400_000;
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar date of an instant in the university's time zone, as YYYY-MM-DD. */
export const localDate = (instant = new Date()) => dayFormat.format(instant);

/** DATE columns are stored and compared as midnight UTC. */
export const asDateColumn = (day: string) => new Date(`${day}T00:00:00.000Z`);
export const today = () => asDateColumn(localDate());
export const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The instant at which a calendar date begins in the university's time zone. */
export const startOfLocalDay = (day: Date): Date => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: env.APP_TIMEZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(day);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wallClock = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return new Date(day.getTime() - (wallClock - day.getTime()));
};

/** Range filter for a DATE column. */
export const dateColumnRange = (from?: Date, to?: Date) =>
  from || to ? { ...(from && { gte: from }), ...(to && { lte: to }) } : undefined;

/** Range filter for a DATETIME column, with `to` inclusive of the whole day. */
export const instantRange = (from?: Date, to?: Date) =>
  from || to
    ? { ...(from && { gte: startOfLocalDay(from) }), ...(to && { lt: startOfLocalDay(addDays(to, 1)) }) }
    : undefined;

export const weekdayOf = (date: Date): DayOfWeek | null =>
  ([null, 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const)[date.getUTCDay()];
