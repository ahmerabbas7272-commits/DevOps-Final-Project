import { prisma, type Tx } from '../config/prisma';

export interface Actor {
  id: number | null;
  ip?: string;
}

/** Records who did what. Pass the transaction client to commit it together with the change. */
export const audit = (
  actor: Actor,
  action: string,
  entity: string,
  entityId: number | null,
  summary: string,
  tx: Tx = prisma,
) =>
  tx.auditLog.create({
    data: { userId: actor.id, action, entity, entityId, summary: summary.slice(0, 255), ipAddress: actor.ip?.slice(0, 45) },
  });
