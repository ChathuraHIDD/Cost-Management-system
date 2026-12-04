import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit, notify } from "@/lib/server/audit";
import { loadProjectFor } from "@/lib/server/projects";
import { reasonSchema } from "@/lib/validation";

export const POST = route<IdCtx>(async (req, { params }) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const { reason } = z.object({ reason: reasonSchema }).parse(await readJson(req));
  const p = await loadProjectFor(user, id);
  if (p.status !== "PENDING") throw new HttpError(409, "Only projects awaiting approval can be withdrawn.");
  await prisma.$transaction(async (tx) => {
    const res = await tx.approvalRequest.updateMany({ where: { projectId: id, status: "PENDING" }, data: { status: "WITHDRAWN", decidedAt: new Date(), decisionRemarks: `Withdrawn by engineer: ${reason}` } });
    if (res.count === 0) throw new HttpError(409, "This request was already decided. Reload the page.");
    await tx.project.update({ where: { id }, data: { status: "DRAFT" } });
    const finance = await tx.user.findMany({ where: { role: "FINANCE", active: true }, select: { id: true } });
    await notify(tx, finance.map((f) => f.id), { title: `Approval withdrawn: ${p.refNo}`, body: reason, link: "/approvals" });
    await audit(tx, { userId: user.id, action: "WITHDRAW", entity: "Project", entityId: id, summary: `Withdrew approval request for ${p.refNo}`, reason });
  });
  return ok({ ok: true });
});
