import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, route } from "@/lib/server/http";

export const GET = route(async () => {
  const user = await requireUser();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  if (user.role === "FINANCE") {
    const [pending, approvedMonth, declinedMonth, approvedValue, recent] = await Promise.all([
      prisma.approvalRequest.count({ where: { status: "PENDING" } }),
      prisma.approvalRequest.count({ where: { status: "APPROVED", decidedAt: { gte: monthStart } } }),
      prisma.approvalRequest.count({ where: { status: "DECLINED", decidedAt: { gte: monthStart } } }),
      prisma.approvalRequest.aggregate({ _sum: { approvedTotal: true }, where: { status: "APPROVED", decidedAt: { gte: monthStart } } }),
      prisma.approvalRequest.findMany({
        where: { status: "PENDING" }, orderBy: { submittedAt: "asc" }, take: 8,
        select: { id: true, revision: true, submittedAt: true, submittedTotal: true, project: { select: { refNo: true, customerName: true } }, submittedBy: { select: { fullName: true } } },
      }),
    ]);
    return ok({ role: user.role, stats: { pending, approvedMonth, declinedMonth, approvedValue: approvedValue._sum.approvedTotal ?? 0 }, pendingList: recent });
  }

  const scope = user.role === "ENGINEER" ? { ownerId: user.id } : {};
  const [byStatus, recent, products, users, valueMonth] = await Promise.all([
    prisma.project.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
    prisma.project.findMany({
      where: scope, orderBy: { updatedAt: "desc" }, take: 8,
      select: { id: true, refNo: true, status: true, customerName: true, sellingPrice: true, updatedAt: true, owner: { select: { fullName: true } } },
    }),
    prisma.product.count({ where: { archived: false } }),
    user.role === "ADMIN" ? prisma.user.count({ where: { active: true } }) : Promise.resolve(null),
    prisma.approvalRequest.aggregate({ _sum: { approvedTotal: true }, where: { status: "APPROVED", decidedAt: { gte: monthStart }, ...(user.role === "ENGINEER" ? { project: { ownerId: user.id } } : {}) } }),
  ]);
  const counts = { DRAFT: 0, PENDING: 0, APPROVED: 0, DECLINED: 0 } as Record<string, number>;
  for (const r of byStatus) counts[r.status] = r._count._all;
  return ok({ role: user.role, counts, recent, products, users, approvedValueMonth: valueMonth._sum.approvedTotal ?? 0 });
});
