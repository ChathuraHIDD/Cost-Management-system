import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { kitSchema } from "@/lib/validation";

/** Any engineer may update a shared list (every change is audited). */
export const PUT = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const data = kitSchema.parse(await readJson(req));
  const current = await prisma.kit.findUnique({ where: { id } });
  if (!current) throw new HttpError(404, "List not found.");
  const clash = await prisma.kit.findFirst({ where: { id: { not: id }, name: { equals: data.name, mode: "insensitive" } } });
  if (clash) throw new HttpError(409, `A list called "${clash.name}" already exists.`);
  const kit = await prisma.$transaction(async (tx) => {
    const k = await tx.kit.update({ where: { id }, data });
    await audit(tx, { userId: user.id, action: "UPDATE", entity: "Kit", entityId: id, summary: `Updated system list "${k.name}" (${data.items.length} items)` });
    return k;
  });
  return ok({ kit });
});

/** Only the person who created a list, or an administrator, may delete it. */
export const DELETE = route<IdCtx>(async (_req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const current = await prisma.kit.findUnique({ where: { id } });
  if (!current) throw new HttpError(404, "List not found.");
  if (user.role !== "ADMIN" && current.createdById !== user.id) throw new HttpError(403, "Only the person who created this list or an administrator can delete it.");
  await prisma.$transaction(async (tx) => {
    await tx.kit.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "Kit", entityId: id, summary: `Deleted system list "${current.name}"` });
  });
  return ok({ ok: true });
});
