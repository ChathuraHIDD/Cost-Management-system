import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { parseSheet, refNoFor, writeSheet } from "@/lib/server/projects";

export const GET = route(async (req) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const where: Prisma.ProjectWhereInput = {};
  if (user.role === "ENGINEER") where.ownerId = user.id;
  if (status && ["DRAFT", "PENDING", "APPROVED", "DECLINED"].includes(status)) where.status = status as Prisma.ProjectWhereInput["status"];
  const projects = await prisma.project.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, refNo: true, status: true, customerName: true, systemSize: true, inverter: true,
      totalCost: true, sellingPrice: true, marginPct: true, createdAt: true, updatedAt: true, submittedAt: true, decidedAt: true,
      owner: { select: { fullName: true, username: true } },
      _count: { select: { items: true, approvals: true } },
    },
  });
  return ok({ projects });
});

export const POST = route(async (req) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const body = z.object({ sheet: z.unknown() }).parse(await readJson(req));
  const sheet = parseSheet(body.sheet);
  const project = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: { refNo: `TMP-${crypto.randomUUID()}`, customerName: sheet.customer.customerName, ownerId: user.id },
    });
    await tx.project.update({ where: { id: created.id }, data: { refNo: refNoFor(created.seq, created.createdAt) } });
    const p = await writeSheet(tx, created.id, sheet);
    await audit(tx, { userId: user.id, action: "CREATE", entity: "Project", entityId: p.id, summary: `Created project ${p.refNo} for ${p.customerName}` });
    return p;
  });
  return ok({ project: { id: project.id, refNo: project.refNo } }, 201);
});
