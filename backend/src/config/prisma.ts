import { Prisma, PrismaClient } from '@prisma/client';

// Money and marks are DECIMAL in MySQL; send them to the client as JSON numbers.
(Prisma.Decimal.prototype as unknown as { toJSON: () => number }).toJSON = function (this: Prisma.Decimal) {
  return this.toNumber();
};

export const prisma = new PrismaClient({ log: ['warn'] });

export type Tx = Prisma.TransactionClient;
