import { Prisma, type FeePayment, type FeeStatus } from '@prisma/client';
import type { z } from 'zod';
import { prisma, type Tx } from '../config/prisma';
import type { AuthUser } from '../types';
import { audit, type Actor } from '../utils/audit';
import { addDays, dateColumnRange, isoDay, today } from '../utils/dates';
import { badRequest, conflict, notFound } from '../utils/errors';
import { skipTake, toPage } from '../utils/http';
import { nextNumber, nextNumbers } from '../utils/sequence';
import type * as v from '../validators';
import { notifyUsers } from './notification.service';

const { Decimal } = Prisma;
type Money = Prisma.Decimal;

const sum = (values: Money[]) => values.reduce((total, v) => total.plus(v), new Decimal(0));
const paidOn = (payments: { amount: Money }[]) => sum(payments.map((p) => p.amount));
const statusFor = (amount: Money, paid: Money): FeeStatus =>
  paid.gte(amount) ? 'PAID' : paid.isZero() ? 'UNPAID' : 'PARTIAL';
const amountText = (value: Money | number) => `Rs ${Number(value).toLocaleString('en-US')}`;

interface Billed {
  amount: Money;
  payments: { amount: Money }[];
}

export const feeTotals = (records: Billed[]) => {
  const billed = sum(records.map((r) => r.amount));
  const paid = sum(records.map((r) => paidOn(r.payments)));
  return { billed, paid, outstanding: billed.minus(paid) };
};

/** Adds the calculated balance and overdue flag to a fee record. */
export const presentFee = <T extends Billed & { dueDate: Date; status: FeeStatus; payments: FeePayment[] }>(
  record: T,
) => {
  const paid = paidOn(record.payments);
  return {
    ...record,
    paid,
    balance: record.amount.minus(paid),
    overdue: record.status !== 'PAID' && record.dueDate < today(),
  };
};

const include = {
  payments: { orderBy: { paidAt: 'desc' } },
  student: {
    select: {
      id: true,
      studentNo: true,
      userId: true,
      user: { select: { fullName: true } },
      program: { select: { code: true, department: { select: { code: true, name: true } } } },
    },
  },
} satisfies Prisma.FeeRecordInclude;

// ---------- Semester fee structures ----------
export const listStructures = () =>
  prisma.feeStructure.findMany({
    include: { program: { select: { id: true, code: true, name: true } } },
    orderBy: [{ program: { code: 'asc' } }, { semester: 'asc' }, { title: 'asc' }],
  });

export const createStructure = async (actor: Actor, input: z.output<typeof v.feeStructureBody>) => {
  const program = await prisma.program.findUnique({ where: { id: input.programId } });
  if (!program) throw badRequest('Choose a program', { programId: 'Choose a program' });
  if (input.semester > program.totalSemesters) {
    throw badRequest('That semester is outside the program', {
      semester: `${program.name} has ${program.totalSemesters} semesters`,
    });
  }
  const structure = await prisma.feeStructure.create({ data: input });
  await audit(actor, 'CREATE', 'FeeStructure', structure.id, `Set ${program.code} semester ${input.semester} fee to ${amountText(input.amount)}`);
  return structure;
};

export const updateStructure = async (actor: Actor, id: number, input: z.output<typeof v.feeStructureUpdate>) => {
  const structure = await prisma.feeStructure.update({ where: { id }, data: input, include: { program: true } });
  await audit(actor, 'UPDATE', 'FeeStructure', id, `Updated ${structure.program.code} semester ${structure.semester} fee`);
  return structure;
};

export const deleteStructure = async (actor: Actor, id: number) => {
  const structure = await prisma.feeStructure.delete({ where: { id }, include: { program: true } });
  await audit(actor, 'DELETE', 'FeeStructure', id, `Deleted ${structure.program.code} semester ${structure.semester} fee`);
};

/** Bills every active student in the program and semester who does not have this fee yet. */
export const generateFromStructure = async (
  actor: Actor,
  id: number,
  { dueDate }: z.output<typeof v.generateFeesBody>,
) => {
  const structure = await prisma.feeStructure.findUnique({ where: { id }, include: { program: true } });
  if (!structure) throw notFound('Fee structure');
  const { semester, title, amount, programId } = structure;
  return prisma.$transaction(async (tx) => {
    const students = await tx.student.findMany({
      where: {
        programId,
        semester,
        user: { status: 'ACTIVE' },
        feeRecords: { none: { semester, title } },
      },
      select: { id: true, userId: true },
      orderBy: { id: 'asc' },
    });
    if (!students.length) return { created: 0 };
    const invoices = await nextNumbers(tx, 'INV', students.length);
    await tx.feeRecord.createMany({
      data: students.map((s, i) => ({ invoiceNo: invoices[i], studentId: s.id, semester, title, amount, dueDate })),
    });
    await notifyUsers(
      tx,
      students.map((s) => s.userId),
      {
        type: 'FEE',
        title: 'New fee invoice',
        message: `${title} of ${amountText(amount)} is due on ${isoDay(dueDate)}.`,
        link: '/fees',
      },
    );
    await audit(actor, 'GENERATE', 'FeeRecord', null, `Billed ${students.length} ${structure.program.code} student(s) for ${title}`, tx);
    return { created: students.length };
  });
};

// ---------- Fee records ----------
const feeWhere = (user: AuthUser, q: Partial<z.output<typeof v.feeQuery>>): Prisma.FeeRecordWhereInput => ({
  studentId: user.role === 'STUDENT' ? (user.studentId ?? -1) : q.studentId,
  semester: q.semester,
  ...(q.status === 'OVERDUE'
    ? { status: { not: 'PAID' }, dueDate: { lt: today() } }
    : q.status && { status: q.status }),
  AND: [
    q.departmentId ? { student: { program: { departmentId: q.departmentId } } } : {},
    q.search
      ? {
          OR: [
            { invoiceNo: { contains: q.search } },
            { title: { contains: q.search } },
            { student: { studentNo: { contains: q.search } } },
            { student: { user: { fullName: { contains: q.search } } } },
          ],
        }
      : {},
  ],
});

/** Totals over the filtered records, calculated by the database. */
export const totalsWhere = async (where: Prisma.FeeRecordWhereInput) => {
  const [billed, paid] = await Promise.all([
    prisma.feeRecord.aggregate({ where, _sum: { amount: true }, _count: { _all: true } }),
    prisma.feePayment.aggregate({ where: { feeRecord: where }, _sum: { amount: true } }),
  ]);
  const billedSum = billed._sum.amount ?? new Decimal(0);
  const paidSum = paid._sum.amount ?? new Decimal(0);
  return { records: billed._count._all, billed: billedSum, paid: paidSum, outstanding: billedSum.minus(paidSum) };
};

export const listFees = async (user: AuthUser, q: z.output<typeof v.feeQuery>) => {
  const where = feeWhere(user, q);
  const [rows, total, totals] = await Promise.all([
    prisma.feeRecord.findMany({ where, include, orderBy: [{ dueDate: 'desc' }, { id: 'desc' }], ...skipTake(q) }),
    prisma.feeRecord.count({ where }),
    totalsWhere(where),
  ]);
  return { ...toPage(rows.map(presentFee), total, q), totals };
};

export const getFee = async (user: AuthUser, id: number) => {
  const record = await prisma.feeRecord.findFirst({
    where: { AND: [{ id }, feeWhere(user, {})] },
    include: { ...include, payments: { orderBy: { paidAt: 'desc' }, include: { receivedBy: { select: { fullName: true } } } } },
  });
  if (!record) throw notFound('Fee record');
  return presentFee(record);
};

export const createFee = async (user: AuthUser, actor: Actor, input: z.output<typeof v.feeRecordBody>) => {
  const student = await prisma.student.findUnique({ where: { id: input.studentId }, include: { user: true } });
  if (!student) throw badRequest('Choose a student', { studentId: 'Choose a student' });
  const id = await prisma.$transaction(async (tx) => {
    const record = await tx.feeRecord.create({ data: { ...input, invoiceNo: await nextNumber(tx, 'INV') } });
    await notifyUsers(tx, [student.userId], {
      type: 'FEE',
      title: 'New fee invoice',
      message: `${input.title} of ${amountText(input.amount)} is due on ${isoDay(input.dueDate)}.`,
      link: '/fees',
    });
    await audit(actor, 'CREATE', 'FeeRecord', record.id, `Billed ${student.user.fullName} ${amountText(input.amount)} (${record.invoiceNo})`, tx);
    return record.id;
  });
  return getFee(user, id);
};

/** Locks the record so concurrent payments and edits are applied one at a time. */
const lockFee = async (tx: Tx, id: number) => {
  await tx.$queryRaw`SELECT id FROM fee_records WHERE id = ${id} FOR UPDATE`;
  const record = await tx.feeRecord.findUnique({ where: { id }, include });
  if (!record) throw notFound('Fee record');
  return { record, paid: paidOn(record.payments) };
};

export const updateFee = async (
  user: AuthUser,
  actor: Actor,
  id: number,
  input: z.output<typeof v.feeRecordUpdate>,
) => {
  await prisma.$transaction(async (tx) => {
    const { record, paid } = await lockFee(tx, id);
    const amount = input.amount === undefined ? record.amount : new Decimal(input.amount);
    if (amount.lt(paid)) {
      throw badRequest('The amount is below what has been paid', { amount: `${amountText(paid)} has already been paid` });
    }
    await tx.feeRecord.update({ where: { id }, data: { ...input, status: statusFor(amount, paid) } });
    await audit(actor, 'UPDATE', 'FeeRecord', id, `Updated invoice ${record.invoiceNo}`, tx);
  });
  return getFee(user, id);
};

export const deleteFee = async (actor: Actor, id: number) =>
  prisma.$transaction(async (tx) => {
    const { record } = await lockFee(tx, id);
    if (record.payments.length) throw conflict('This invoice has payments recorded against it, so it cannot be deleted');
    await tx.feeRecord.delete({ where: { id } });
    await audit(actor, 'DELETE', 'FeeRecord', id, `Deleted invoice ${record.invoiceNo}`, tx);
  });

export const recordPayment = async (
  user: AuthUser,
  actor: Actor,
  id: number,
  input: z.output<typeof v.paymentBody>,
) => {
  if (input.paidAt > today()) {
    throw badRequest('The payment date cannot be in the future', { paidAt: 'Choose today or an earlier date' });
  }
  await prisma.$transaction(async (tx) => {
    const { record, paid } = await lockFee(tx, id);
    const balance = record.amount.minus(paid);
    if (balance.lte(0)) throw conflict('This invoice is already paid in full');
    if (balance.lt(input.amount)) {
      throw badRequest('The payment is more than the balance', { amount: `The balance is ${amountText(balance)}` });
    }
    const receiptNo = await nextNumber(tx, 'RCP');
    await tx.feePayment.create({ data: { ...input, feeRecordId: id, receiptNo, receivedById: user.id } });
    await tx.feeRecord.update({
      where: { id },
      data: { status: statusFor(record.amount, paid.plus(input.amount)) },
    });
    await notifyUsers(tx, [record.student.userId], {
      type: 'FEE',
      title: 'Payment received',
      message: `We received ${amountText(input.amount)} for ${record.title}. Receipt ${receiptNo}.`,
      link: '/fees',
    });
    await audit(
      actor,
      'PAYMENT',
      'FeeRecord',
      id,
      `Received ${amountText(input.amount)} from ${record.student.user.fullName} (${receiptNo})`,
      tx,
    );
  });
  return getFee(user, id);
};

export const listPayments = async (user: AuthUser, q: z.output<typeof v.paymentQuery>) => {
  const where: Prisma.FeePaymentWhereInput = {
    paidAt: dateColumnRange(q.from, q.to),
    ...(user.role === 'STUDENT' && { feeRecord: { studentId: user.studentId ?? -1 } }),
    ...(q.search && {
      OR: [
        { receiptNo: { contains: q.search } },
        { reference: { contains: q.search } },
        { feeRecord: { invoiceNo: { contains: q.search } } },
        { feeRecord: { student: { studentNo: { contains: q.search } } } },
        { feeRecord: { student: { user: { fullName: { contains: q.search } } } } },
      ],
    }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.feePayment.findMany({
      where,
      include: {
        receivedBy: { select: { fullName: true } },
        feeRecord: {
          select: {
            id: true,
            invoiceNo: true,
            title: true,
            student: { select: { id: true, studentNo: true, user: { select: { fullName: true } } } },
          },
        },
      },
      orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
      ...skipTake(q),
    }),
    prisma.feePayment.count({ where }),
  ]);
  return toPage(rows, total, q);
};

/** Reminds students about chosen invoices, or about everything overdue or due within a week. */
export const sendReminders = async (actor: Actor, feeRecordIds?: number[]) => {
  const records = await prisma.feeRecord.findMany({
    where: {
      status: { not: 'PAID' },
      student: { user: { status: 'ACTIVE' } },
      ...(feeRecordIds ? { id: { in: feeRecordIds } } : { dueDate: { lte: addDays(today(), 7) } }),
    },
    include,
  });
  await prisma.$transaction(async (tx) => {
    await tx.notification.createMany({
      data: records.map((r) => {
        const overdue = r.dueDate < today();
        return {
          userId: r.student.userId,
          type: 'FEE' as const,
          title: overdue ? 'Fee payment overdue' : 'Fee payment reminder',
          message: `${amountText(r.amount.minus(paidOn(r.payments)))} for ${r.title} (${r.invoiceNo}) ${overdue ? 'was' : 'is'} due on ${isoDay(r.dueDate)}.`,
          link: '/fees',
        };
      }),
    });
    await audit(actor, 'REMIND', 'FeeRecord', null, `Sent ${records.length} fee reminder(s)`, tx);
  });
  return { sent: records.length };
};
