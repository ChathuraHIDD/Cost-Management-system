import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, readJson, route } from "@/lib/server/http";

export const GET = route(async () => {
  const user = await requireUser();
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.notification.count({ where: { userId: user.id, read: false } }),
  ]);
  return ok({ items, unread });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const { ids } = z.object({ ids: z.array(z.string()).max(200).optional() }).parse(await readJson(req));
  await prisma.notification.updateMany({ where: { userId: user.id, ...(ids ? { id: { in: ids } } : {}) }, data: { read: true } });
  return ok({ ok: true });
});
