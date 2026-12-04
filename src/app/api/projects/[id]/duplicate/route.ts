import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, route, type IdCtx } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { loadProjectFor, projectToSheet, refNoFor, writeSheet } from "@/lib/server/projects";
import { newKey } from "@/lib/calc";

export const POST = route<IdCtx>(async (_req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const p = await loadProjectFor(user, id);
  const sheet = projectToSheet(p);
  sheet.items = sheet.items.map((i) => ({ ...i, key: newKey("i") }));
  const copy = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({ data: { refNo: `TMP-${crypto.randomUUID()}`, customerName: sheet.customer.customerName, ownerId: user.id } });
    await tx.project.update({ where: { id: created.id }, data: { refNo: refNoFor(created.seq, created.createdAt) } });
    const c = await writeSheet(tx, created.id, sheet);
    await audit(tx, { userId: user.id, action: "DUPLICATE", entity: "Project", entityId: c.id, summary: `Duplicated ${p.refNo} as ${c.refNo}` });
    return c;
  });
  return ok({ project: { id: copy.id, refNo: copy.refNo } }, 201);
});
