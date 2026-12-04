import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit, notify } from "@/lib/server/audit";
import { loadProjectFor, projectToSheet } from "@/lib/server/projects";
import { computeTotals } from "@/lib/calc";
import { signatureSchema } from "@/lib/validation";

export const POST = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const { note, signatureData, saveSignature } = z
    .object({
      note: z.string().trim().max(1000).default(""),
      signatureData: signatureSchema,
      saveSignature: z.boolean().default(false),
    })
    .parse(await readJson(req));
  const p = await loadProjectFor(user, id);
  if (p.status === "PENDING") throw new HttpError(409, "This project is already awaiting approval.");
  if (p.status === "APPROVED") throw new HttpError(409, "This project is already approved.");
  if (!p.items.length) throw new HttpError(400, "Add at least one item before sending for approval.");
  const sheet = projectToSheet(p);
  const totals = computeTotals(sheet);
  if (totals.totalCost <= 0) throw new HttpError(400, "The project total cost must be greater than zero.");

  const approval = await prisma.$transaction(async (tx) => {
    const last = await tx.approvalRequest.findFirst({ where: { projectId: id }, orderBy: { revision: "desc" }, select: { revision: true } });
    const snap = sheet as unknown as Prisma.InputJsonValue;
    const a = await tx.approvalRequest.create({
      data: {
        projectId: id,
        revision: (last?.revision ?? 0) + 1,
        submittedById: user.id,
        engineerNote: note,
        engineerSignature: signatureData,
        submittedSnapshot: snap,
        workingSnapshot: snap,
        submittedTotal: totals.grandTotal,
      },
    });
    if (saveSignature) await tx.user.update({ where: { id: user.id }, data: { signatureData } });
    await tx.project.update({ where: { id }, data: { status: "PENDING", submittedAt: new Date(), decidedAt: null } });
    const finance = await tx.user.findMany({ where: { role: "FINANCE", active: true }, select: { id: true } });
    await notify(tx, finance.map((f) => f.id), {
      title: `Approval requested: ${p.refNo}`,
      body: `${p.customerName} — submitted by ${user.fullName}`,
      link: `/approvals/${a.id}`,
    });
    await audit(tx, { userId: user.id, action: "SUBMIT", entity: "Project", entityId: id, summary: `Sent ${p.refNo} for approval (revision ${a.revision})` });
    return a;
  });
  return ok({ approval: { id: approval.id, revision: approval.revision } }, 201);
});
