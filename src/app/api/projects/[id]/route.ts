import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { loadProjectFor, parseSheet, projectToSheet, writeSheet } from "@/lib/server/projects";
import { reasonSchema } from "@/lib/validation";

export const GET = route<IdCtx>(async (_req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const p = await loadProjectFor(user, id);
  // Engineers only ever see the decision outcome, never finance's working copy or private notes.
  const approvals = await prisma.approvalRequest.findMany({
    where: { projectId: id },
    orderBy: { revision: "desc" },
    select: {
      id: true, revision: true, status: true, submittedAt: true, decidedAt: true, engineerNote: true,
      decisionRemarks: true, signatoryName: true, signatoryTitle: true, submittedTotal: true, approvedTotal: true,
      decidedBy: { select: { fullName: true } },
    },
  });
  return ok({
    project: {
      id: p.id, refNo: p.refNo, status: p.status, owner: p.owner, createdAt: p.createdAt, updatedAt: p.updatedAt,
      submittedAt: p.submittedAt, decidedAt: p.decidedAt,
    },
    sheet: projectToSheet(p),
    approvals,
  });
});

export const PUT = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const p = await loadProjectFor(user, id);
  if (p.status === "PENDING") throw new HttpError(409, "This project is awaiting approval. Withdraw it before making changes.");
  if (p.status === "APPROVED") throw new HttpError(409, "Approved projects are locked. Duplicate it to start a new revision.");
  const body = z.object({ sheet: z.unknown(), expectedUpdatedAt: z.string().optional() }).parse(await readJson(req));
  if (body.expectedUpdatedAt && new Date(body.expectedUpdatedAt).getTime() !== p.updatedAt.getTime()) {
    throw new HttpError(409, "This project was changed elsewhere since you opened it. Reload to see the latest version.");
  }
  const sheet = parseSheet(body.sheet);
  const updated = await prisma.$transaction(async (tx) => {
    const u = await writeSheet(tx, id, sheet);
    const final = p.status === "DECLINED" ? await tx.project.update({ where: { id }, data: { status: "DRAFT" } }) : u;
    await audit(tx, { userId: user.id, action: "UPDATE", entity: "Project", entityId: id, summary: `Saved project ${p.refNo}` });
    return final;
  });
  return ok({ project: { id: updated.id, status: updated.status, updatedAt: updated.updatedAt } });
});

export const DELETE = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const { reason } = z.object({ reason: reasonSchema }).parse(await readJson(req));
  const p = await loadProjectFor(user, id);
  if (user.role === "ENGINEER" && (p.status === "PENDING" || p.status === "APPROVED")) {
    throw new HttpError(409, p.status === "PENDING" ? "Withdraw the approval request before deleting." : "Approved projects cannot be deleted. Contact the administrator.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.project.delete({ where: { id } });
    await audit(tx, { userId: user.id, action: "DELETE", entity: "Project", entityId: id, summary: `Deleted project ${p.refNo} (${p.customerName})`, reason });
  });
  return ok({ ok: true });
});
