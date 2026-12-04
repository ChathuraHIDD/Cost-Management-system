import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, route } from "@/lib/server/http";

export const GET = route(async (req) => {
  await requireUser(["ENGINEER", "ADMIN"]);
  const url = new URL(req.url);
  const take = Math.min(Number(url.searchParams.get("take")) || 300, 1000);
  const history = await prisma.productHistory.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: {
      changedBy: { select: { fullName: true, username: true } },
      product: { select: { id: true, code: true, description: true, archived: true } },
    },
  });
  return ok({ history });
});
