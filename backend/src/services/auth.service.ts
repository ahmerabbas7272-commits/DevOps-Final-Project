import type { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { signToken } from '../middleware/auth';
import { audit, type Actor } from '../utils/audit';
import { badRequest, forbidden, unauthorized } from '../utils/errors';
import { dummyHash, hashPassword, hashToken, newResetToken, verifyPassword } from '../utils/passwords';
import type * as v from '../validators';

const RESET_MINUTES = 30;

export const login = async (input: z.output<typeof v.loginBody>, ip?: string) => {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const matches = await verifyPassword(input.password, user?.passwordHash ?? dummyHash);
  if (!user || !matches) {
    await audit({ id: null, ip }, 'LOGIN_FAILED', 'User', user?.id ?? null, `Failed sign-in for ${input.email}`);
    throw unauthorized('The email or password is incorrect');
  }
  if (user.status !== 'ACTIVE') throw forbidden('This account is not active. Please contact the administration');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ id: user.id, ip }, 'LOGIN', 'User', user.id, `${user.fullName} signed in`);
  return { userId: user.id, token: signToken(user.id, user.tokenVersion) };
};

/**
 * There is no mail server in this project. The reset link goes to the server log, and
 * administrators are notified so they can set a temporary password instead.
 * The HTTP response is the same whether or not the account exists.
 */
export const requestPasswordReset = async (email: string, ip?: string) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== 'ACTIVE') return null;
  const { token, hash } = newResetToken();
  await prisma.user.update({
    where: { id: user.id },
    data: { resetTokenHash: hash, resetTokenExpires: new Date(Date.now() + RESET_MINUTES * 60_000) },
  });
  if (env.NODE_ENV !== 'test') {
    console.log(
      `Password reset link for ${user.email} (valid ${RESET_MINUTES} minutes): ${env.APP_URL}/reset-password?token=${token}`,
    );
  }
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } });
  await prisma.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      type: 'SYSTEM' as const,
      title: 'Password reset requested',
      message: `${user.fullName} (${user.email}) asked to reset their password. If they cannot use the reset link, set a temporary password from their profile.`,
    })),
  });
  await audit({ id: user.id, ip }, 'RESET_REQUEST', 'User', user.id, `${user.fullName} requested a password reset`);
  return token;
};

export const resetPassword = async (input: z.output<typeof v.resetPasswordBody>, ip?: string) => {
  const passwordHash = await hashPassword(input.password);
  const where = {
    resetTokenHash: hashToken(input.token),
    resetTokenExpires: { gt: new Date() },
    status: 'ACTIVE' as const,
  };
  const user = await prisma.user.findFirst({ where });
  // The conditional update keeps the token single-use even if two requests race.
  const used = user
    ? await prisma.user.updateMany({
        where: { id: user.id, ...where },
        data: { passwordHash, resetTokenHash: null, resetTokenExpires: null, tokenVersion: { increment: 1 } },
      })
    : { count: 0 };
  if (!user || !used.count) throw badRequest('This reset link is invalid or has expired. Please request a new one');
  await audit({ id: user.id, ip }, 'PASSWORD_RESET', 'User', user.id, `${user.fullName} reset their password`);
};

/** Signs out every other session and returns a fresh token for this one. */
export const changePassword = async (
  actor: Actor & { id: number },
  input: z.output<typeof v.changePasswordBody>,
) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw badRequest('Your current password is incorrect', { currentPassword: 'This password is incorrect' });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(input.newPassword), tokenVersion: { increment: 1 } },
  });
  await audit(actor, 'PASSWORD_CHANGED', 'User', user.id, `${user.fullName} changed their password`);
  return signToken(updated.id, updated.tokenVersion);
};

export const getProfile = (userId: number) =>
  prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      phone: true,
      address: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
      student: {
        select: {
          id: true,
          studentNo: true,
          semester: true,
          enrollmentDate: true,
          program: { select: { name: true, code: true, department: { select: { name: true, code: true } } } },
        },
      },
      teacher: {
        select: {
          id: true,
          employeeNo: true,
          designation: true,
          qualification: true,
          joiningDate: true,
          department: { select: { name: true, code: true } },
        },
      },
    },
  });

export const updateProfile = async (actor: Actor & { id: number }, input: z.output<typeof v.profileBody>) => {
  await prisma.user.update({ where: { id: actor.id }, data: input });
  await audit(actor, 'UPDATE', 'Profile', actor.id, 'Updated their contact details');
  return getProfile(actor.id);
};
