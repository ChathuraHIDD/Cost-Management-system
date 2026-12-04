import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, route } from "@/lib/server/http";

export const GET = route(async (req) => {
  await requireUser(["ADMIN"]);
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const size = 50;
  const q = url.searchParams.get("q")?.trim();
  const entity = url.searchParams.get("entity");
  const where: Prisma.AuditLogWhereInput = {};
  if (entity) where.entity = entity;
  if (q) where.OR = [{ summary: { contains: q, mode: "insensitive" } }, { reason: { contains: q, mode: "insensitive" } }, { user: { username: { contains: q, mode: "insensitive" } } }];
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size, include: { user: { select: { fullName: true, username: true } } } }),
    prisma.auditLog.count({ where }),
  ]);
  return ok({ items, total, page, pages: Math.max(1, Math.ceil(total / size)) });
});
