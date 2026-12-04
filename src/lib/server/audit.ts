import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

type Tx = Prisma.TransactionClient | typeof prisma;

export async function audit(
  tx: Tx,
  entry: { userId?: string | null; action: string; entity: string; entityId?: string | null; summary: string; reason?: string | null; meta?: Prisma.InputJsonValue },
) {
  await tx.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      summary: entry.summary,
      reason: entry.reason ?? null,
      meta: entry.meta,
    },
  });
}

export async function notify(tx: Tx, userIds: string[], n: { title: string; body?: string; link?: string }) {
  if (!userIds.length) return;
  await tx.notification.createMany({
    data: userIds.map((userId) => ({ userId, title: n.title, body: n.body ?? "", link: n.link ?? null })),
  });
}
