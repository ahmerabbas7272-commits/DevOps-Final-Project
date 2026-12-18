import type { Tx } from '../config/prisma';
import { localDate } from './dates';

type Prefix = 'STU' | 'EMP' | 'INV' | 'RCP';

/**
 * Reserves `count` consecutive numbers and returns them formatted, e.g. STU-2026-0031.
 * The counter row stays locked until the transaction ends, so numbers are never reused.
 */
export const nextNumbers = async (tx: Tx, prefix: Prefix, count = 1): Promise<string[]> => {
  const year = localDate().slice(0, 4);
  const name = `${prefix}-${year}`;
  await tx.$executeRaw`INSERT INTO id_sequences (name, value) VALUES (${name}, ${count})
    ON DUPLICATE KEY UPDATE value = value + ${count}`;
  const { value } = await tx.idSequence.findUniqueOrThrow({ where: { name } });
  return Array.from({ length: count }, (_, i) => `${name}-${String(value - count + 1 + i).padStart(4, '0')}`);
};

export const nextNumber = async (tx: Tx, prefix: Prefix) => (await nextNumbers(tx, prefix))[0];
