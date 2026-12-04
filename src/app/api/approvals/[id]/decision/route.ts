import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit, notify } from "@/lib/server/audit";
import { parseSheet } from "@/lib/server/projects";
import { computeTotals } from "@/lib/calc";
import { signatureSchema } from "@/lib/validation";

const schema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("APPROVE"),
    sheet: z.unknown(),
    financeNotes: z.string().trim().max(4000).default(""),
    remarks: z.string().trim().max(1000).default(""),
    signatoryName: z.string().trim().min(2, "Enter the name of the approver").max(80),
    signatoryTitle: z.string().trim().max(80).default(""),
    signatureData: signatureSchema,
    saveSignature: z.boolean().default(false),
  }),
  z.object({
    decision: z.literal("DECLINE"),
    financeNotes: z.string().trim().max(4000).default(""),
    remarks: z.string().trim().min(3, "Please give the reason for declining").max(1000),
  }),
]);

export const POST = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["FINANCE", "ADMIN"]);
  const { id } = await params;
  const input = schema.parse(await readJson(req));

  const result = await prisma.$transaction(async (tx) => {
    const a = await tx.approvalRequest.findUnique({ where: { id }, include: { project: true } });
    if (!a) throw new HttpError(404, "Approval request not found.");
    if (a.status !== "PENDING") throw new HttpError(409, "This request has already been decided or withdrawn.");
    const now = new Date();

    if (input.decision === "APPROVE") {
      const sheet = parseSheet(input.sheet);
      if (!sheet.items.length) throw new HttpError(400, "An approved project must contain at least one item.");
      const totals = computeTotals(sheet);
      const claimed = await tx.approvalRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: "APPROVED",
          workingSnapshot: sheet as unknown as Prisma.InputJsonValue,
          finalSnapshot: sheet as unknown as Prisma.InputJsonValue,
          approvedTotal: totals.grandTotal,
          decidedById: user.id,
          decidedAt: now,
          decisionRemarks: input.remarks,
          financeNotes: input.financeNotes,
          signatoryName: input.signatoryName,
          signatoryTitle: input.signatoryTitle,
          signatureData: input.signatureData,
        },
      });
      if (claimed.count === 0) throw new HttpError(409, "This request has already been decided.");
      if (input.saveSignature) await tx.user.update({ where: { id: user.id }, data: { signatureData: input.signatureData } });
      // listings show the signed-off price; the engineer's own sheet is left untouched
      await tx.project.update({ where: { id: a.projectId }, data: { status: "APPROVED", decidedAt: now, sellingPrice: totals.grandTotal } });
      await notify(tx, [a.project.ownerId], {
        title: `Approved: ${a.project.refNo}`,
        body: `${a.project.customerName} was approved by ${input.signatoryName}.`,
        link: `/projects/${a.projectId}`,
      });
      await audit(tx, { userId: user.id, action: "APPROVE", entity: "Approval", entityId: id, summary: `Approved ${a.project.refNo} rev ${a.revision}`, reason: input.remarks || null });
      return { status: "APPROVED" };
    }

    const claimed = await tx.approvalRequest.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "DECLINED", decidedById: user.id, decidedAt: now, decisionRemarks: input.remarks, financeNotes: input.financeNotes },
    });
    if (claimed.count === 0) throw new HttpError(409, "This request has already been decided.");
    await tx.project.update({ where: { id: a.projectId }, data: { status: "DECLINED", decidedAt: now } });
    await notify(tx, [a.project.ownerId], {
      title: `Declined: ${a.project.refNo}`,
      body: input.remarks,
      link: `/projects/${a.projectId}`,
    });
    await audit(tx, { userId: user.id, action: "DECLINE", entity: "Approval", entityId: id, summary: `Declined ${a.project.refNo} rev ${a.revision}`, reason: input.remarks });
    return { status: "DECLINED" };
  });
  return ok(result);
});
