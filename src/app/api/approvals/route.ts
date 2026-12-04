import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, route } from "@/lib/server/http";

/**
 * Approval requests and their history.
 * Finance / admin: every request. Engineers: decisions on their own projects only (no finance internals).
 */
export const GET = route(async (req) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const where: Prisma.ApprovalRequestWhereInput = {};
  if (status && ["PENDING", "APPROVED", "DECLINED", "WITHDRAWN"].includes(status)) where.status = status as Prisma.ApprovalRequestWhereInput["status"];
  if (status === "DECIDED") where.status = { in: ["APPROVED", "DECLINED"] };
  if (user.role === "ENGINEER") where.project = { ownerId: user.id };

  const approvals = await prisma.approvalRequest.findMany({
    where,
    orderBy: [{ submittedAt: "desc" }],
    take: 1000,
    select: {
      id: true, revision: true, status: true, submittedAt: true, decidedAt: true, submittedTotal: true, approvedTotal: true,
      decisionRemarks: true, signatoryName: true, engineerNote: true,
      project: { select: { id: true, refNo: true, customerName: true, systemSize: true, inverter: true } },
      submittedBy: { select: { fullName: true, username: true } },
      decidedBy: { select: { fullName: true } },
    },
  });
  return ok({ approvals });
});
