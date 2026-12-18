import { createHash, randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env';

const ROUNDS = env.NODE_ENV === 'test' ? 4 : 12;

export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

/** Compared against when an email is unknown, so response time does not reveal who has an account. */
export const dummyHash = bcrypt.hashSync('no-such-account', ROUNDS);

export const newResetToken = () => {
  const token = randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
};
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** A one-time password that satisfies the password policy and avoids look-alike characters. */
export const temporaryPassword = () => {
  const pick = (set: string, n: number) => Array.from({ length: n }, () => set[randomInt(set.length)]).join('');
  return `${pick('ABCDEFGHJKMNPQRSTUVWXYZ', 2)}${pick('abcdefghjkmnpqrstuvwxyz', 5)}@${pick('23456789', 4)}`;
};
