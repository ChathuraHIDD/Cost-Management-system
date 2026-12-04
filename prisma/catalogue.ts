// Shared by the seed script and the admin "reset system data" action.
import type { Prisma, PrismaClient } from "@prisma/client";
import { PRODUCT_ROWS, SUPPLIERS, categoryFor, unitFor } from "./seed-products";
import { DEFAULT_KITS } from "../src/lib/default-kits";

type Db = PrismaClient | Prisma.TransactionClient;

/** Loads the original office price list. Call only when the product table is empty. */
export async function importDefaultCatalogue(db: Db): Promise<number> {
  const seen = new Set<string>();
  const data = PRODUCT_ROWS.filter(([code]) => (seen.has(code) ? false : (seen.add(code), true))).map(
    ([code, description, detail, price]) => ({
      code,
      description,
      detail,
      supplier: SUPPLIERS[code] ?? "",
      category: categoryFor(code),
      unit: unitFor(code),
      priceExclVat: price,
    }),
  );
  await db.product.createMany({ data });
  const created = await db.product.findMany({ select: { id: true, priceExclVat: true } });
  await db.productHistory.createMany({
    data: created.map((p) => ({ productId: p.id, action: "CREATED", newPrice: p.priceExclVat, reason: "Initial catalogue import" })),
  });
  return data.length;
}

/** Creates the predefined system lists that do not exist yet (never overwrites edited ones). */
export async function ensureDefaultKits(db: Db): Promise<number> {
  let n = 0;
  for (const k of DEFAULT_KITS) {
    const exists = await db.kit.findUnique({ where: { name: k.name }, select: { id: true } });
    if (exists) continue;
    await db.kit.create({ data: { name: k.name, description: k.description, items: k.items } });
    n++;
  }
  return n;
}

/**
 * Clears test data (admin "Reset system data"). Run inside a transaction.
 * Keeps users, saved signatures and settings. Project numbering restarts at 0001.
 */
export async function resetSystemData(tx: Prisma.TransactionClient, resetProducts: boolean) {
  const notifications = await tx.notification.deleteMany({});
  const approvals = await tx.approvalRequest.deleteMany({});
  await tx.projectItem.deleteMany({});
  const projects = await tx.project.deleteMany({});
  await tx.auditLog.deleteMany({});
  await tx.$executeRawUnsafe(`ALTER SEQUENCE "Project_seq_seq" RESTART WITH 1`);
  let products = 0;
  if (resetProducts) {
    await tx.productHistory.deleteMany({});
    await tx.product.deleteMany({});
    products = await importDefaultCatalogue(tx);
    await tx.kit.deleteMany({});
    await ensureDefaultKits(tx);
  }
  return { projects: projects.count, approvals: approvals.count, notifications: notifications.count, products };
}
