import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { productSchema, reasonSchema } from "@/lib/validation";

const FIELDS = ["code", "description", "detail", "supplier", "category", "unit", "priceExclVat"] as const;

const patchSchema = z.union([
  z.object({ action: z.literal("restore"), reason: reasonSchema }),
  productSchema.extend({ action: z.literal("update"), reason: z.string().trim().max(500).default("") }),
]);

export const PATCH = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const input = patchSchema.parse(await readJson(req));
  const current = await prisma.product.findUnique({ where: { id } });
  if (!current) throw new HttpError(404, "Product not found.");

  if (input.action === "restore") {
    if (!current.archived) throw new HttpError(400, "This product is already active.");
    const clash = await prisma.product.findFirst({ where: { id: { not: id }, archived: false, code: { equals: current.code, mode: "insensitive" } } });
    if (clash) throw new HttpError(409, "An active product already uses this code.");
    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.update({ where: { id }, data: { archived: false } });
      await tx.productHistory.create({ data: { productId: id, action: "RESTORED", changedById: user.id, reason: input.reason } });
      await audit(tx, { userId: user.id, action: "RESTORE", entity: "Product", entityId: id, summary: `Restored product ${p.code}`, reason: input.reason });
      return p;
    });
    return ok({ product });
  }

  if (current.archived) throw new HttpError(400, "Restore this product before editing it.");
  const { action: _a, reason, ...data } = input;
  void _a;
  if (data.code.toLowerCase() !== current.code.toLowerCase()) {
    const clash = await prisma.product.findFirst({ where: { id: { not: id }, code: { equals: data.code, mode: "insensitive" } } });
    if (clash) throw new HttpError(409, `Item code "${clash.code}" already exists.`);
  }
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const f of FIELDS) if (current[f] !== data[f]) changes[f] = { from: current[f], to: data[f] };
  if (!Object.keys(changes).length) return ok({ product: current, unchanged: true });
  if (changes.priceExclVat && reason.length < 3) throw new HttpError(400, "Please give a reason for the price change.");

  const product = await prisma.$transaction(async (tx) => {
    const p = await tx.product.update({ where: { id }, data });
    await tx.productHistory.create({
      data: {
        productId: id,
        action: "UPDATED",
        oldPrice: current.priceExclVat,
        newPrice: p.priceExclVat,
        changes: changes as Prisma.InputJsonValue,
        changedById: user.id,
        reason: reason || null,
      },
    });
    await audit(tx, {
      userId: user.id,
      action: "UPDATE",
      entity: "Product",
      entityId: id,
      summary: `Updated product ${p.code} (${Object.keys(changes).join(", ")})`,
      reason: reason || null,
      meta: changes as Prisma.InputJsonValue,
    });
    return p;
  });
  return ok({ product });
});

/** Products are archived, never hard-deleted, so price history and past projects stay intact. */
export const DELETE = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const { reason } = z.object({ reason: reasonSchema }).parse(await readJson(req));
  const current = await prisma.product.findUnique({ where: { id } });
  if (!current) throw new HttpError(404, "Product not found.");
  if (current.archived) throw new HttpError(400, "This product is already deleted.");
  await prisma.$transaction(async (tx) => {
    await tx.product.update({ where: { id }, data: { archived: true } });
    await tx.productHistory.create({ data: { productId: id, action: "ARCHIVED", changedById: user.id, reason } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "Product", entityId: id, summary: `Deleted product ${current.code} — ${current.description}`, reason });
  });
  return ok({ ok: true });
});
