import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, route, type IdCtx } from "@/lib/server/http";

export const GET = route<IdCtx>(async (_req, { params }) => {
  await requireUser(["ENGINEER", "ADMIN"]);
  const { id } = await params;
  const history = await prisma.productHistory.findMany({
    where: { productId: id },
    orderBy: { createdAt: "desc" },
    include: { changedBy: { select: { fullName: true, username: true } } },
  });
  return ok({ history });
});
