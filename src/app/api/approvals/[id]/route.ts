import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { parseSheet } from "@/lib/server/projects";

export const GET = route<IdCtx>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const a = await prisma.approvalRequest.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, refNo: true, ownerId: true, status: true, owner: { select: { fullName: true, username: true } } } },
      submittedBy: { select: { fullName: true, username: true } },
      decidedBy: { select: { fullName: true } },
    },
  });
  if (!a) throw new HttpError(404, "Approval request not found.");

  if (user.role === "ENGINEER") {
    if (a.project.ownerId !== user.id) throw new HttpError(404, "Approval request not found.");
    // Engineer view: the outcome only. The approved document is released once signed.
    return ok({
      approval: {
        id: a.id, revision: a.revision, status: a.status, submittedAt: a.submittedAt, decidedAt: a.decidedAt,
        decisionRemarks: a.decisionRemarks, signatoryName: a.signatoryName, signatoryTitle: a.signatoryTitle,
        signatureData: a.status === "APPROVED" ? a.signatureData : null,
        engineerSignature: a.engineerSignature,
        sheet: a.status === "APPROVED" ? a.finalSnapshot : null,
        project: { id: a.project.id, refNo: a.project.refNo, owner: a.project.owner },
        submittedBy: a.submittedBy, decidedBy: a.decidedBy, approvedTotal: a.approvedTotal,
      },
    });
  }

  return ok({
    approval: {
      ...a,
      sheet: a.status === "APPROVED" ? a.finalSnapshot : a.workingSnapshot,
      project: { id: a.project.id, refNo: a.project.refNo, status: a.project.status, owner: a.project.owner },
    },
  });
});

/** Finance saves edits to its own working copy; the engineer's project is untouched. */
export const PUT = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["FINANCE", "ADMIN"]);
  const { id } = await params;
  const body = z.object({ sheet: z.unknown(), financeNotes: z.string().trim().max(4000).default("") }).parse(await readJson(req));
  const sheet = parseSheet(body.sheet);
  const res = await prisma.approvalRequest.updateMany({
    where: { id, status: "PENDING" },
    data: { workingSnapshot: sheet as unknown as Prisma.InputJsonValue, financeNotes: body.financeNotes },
  });
  if (res.count === 0) throw new HttpError(409, "This request is no longer pending. Reload the page.");
  await audit(prisma, { userId: user.id, action: "UPDATE", entity: "Approval", entityId: id, summary: "Saved changes to approval working copy" });
  return ok({ ok: true });
});
