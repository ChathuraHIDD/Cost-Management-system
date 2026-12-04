import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { productSchema } from "@/lib/validation";

const schema = z.object({
  fileName: z.string().trim().max(200).default(""),
  reason: z.string().trim().min(3, "Give a reason, e.g. the supplier and date of the price list").max(500),
  updates: z.array(z.object({ id: z.string().min(1).max(40), priceExclVat: z.number().finite().min(0).max(1e11) })).max(2000),
  creates: z.array(productSchema).max(2000),
});

/** Applies the reviewed rows from a supplier PDF: price updates and new products, all or nothing. */
export const POST = route(async (req) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const input = schema.parse(await readJson(req));
  if (!input.updates.length && !input.creates.length) throw new HttpError(400, "Nothing selected to update.");

  const ids = [...new Set(input.updates.map((u) => u.id))];
  if (ids.length !== input.updates.length) throw new HttpError(400, "A product appears more than once. Keep one price per product.");
  const codes = input.creates.map((c) => c.code.toLowerCase());
  if (new Set(codes).size !== codes.length) throw new HttpError(400, "Two new products have the same item code.");

  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.product.findMany({ where: { id: { in: ids } } });
    const byId = new Map(current.map((p) => [p.id, p]));
    let updated = 0;
    for (const u of input.updates) {
      const p = byId.get(u.id);
      if (!p) throw new HttpError(404, "A product in this list no longer exists. Upload the PDF again.");
      if (p.archived) throw new HttpError(400, `${p.code} is deleted. Restore it before updating its price.`);
      const price = Math.round(u.priceExclVat * 100) / 100;
      if (Math.abs(price - p.priceExclVat) < 0.005) continue;
      await tx.product.update({ where: { id: p.id }, data: { priceExclVat: price } });
      await tx.productHistory.create({
        data: {
          productId: p.id, action: "UPDATED", oldPrice: p.priceExclVat, newPrice: price,
          changes: { priceExclVat: { from: p.priceExclVat, to: price } } as Prisma.InputJsonValue,
          changedById: user.id, reason: `${input.reason} (PDF import)`,
        },
      });
      updated++;
    }

    if (input.creates.length) {
      const clash = await tx.product.findMany({
        where: { OR: input.creates.map((c) => ({ code: { equals: c.code, mode: "insensitive" as const } })) },
        select: { code: true },
      });
      if (clash.length) throw new HttpError(409, `These item codes already exist: ${clash.map((c) => c.code).join(", ")}. Match them to the existing product instead.`);
    }
    for (const c of input.creates) {
      const p = await tx.product.create({ data: c });
      await tx.productHistory.create({ data: { productId: p.id, action: "CREATED", newPrice: p.priceExclVat, changedById: user.id, reason: `${input.reason} (PDF import)` } });
    }

    await audit(tx, {
      userId: user.id,
      action: "IMPORT",
      entity: "Product",
      summary: `Price list import${input.fileName ? ` from ${input.fileName}` : ""}: ${updated} price${updated === 1 ? "" : "s"} updated, ${input.creates.length} product${input.creates.length === 1 ? "" : "s"} added`,
      reason: input.reason,
    });
    return { updated, created: input.creates.length };
  }, { timeout: 30_000 });

  return ok(result);
});
