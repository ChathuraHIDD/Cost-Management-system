import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { hashPassword, requireUser, toSafeUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route, type IdCtx } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { passwordSchema, reasonSchema } from "@/lib/validation";

const patchSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(120).or(z.literal("")).optional(),
  role: z.enum(["ADMIN", "ENGINEER", "FINANCE"]).optional(),
  active: z.boolean().optional(),
  newPassword: passwordSchema.optional(),
  unlock: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
});

async function activeAdminCount(excludeId: string) {
  return prisma.user.count({ where: { role: "ADMIN", active: true, id: { not: excludeId } } });
}

export const PATCH = route<IdCtx>(async (req, { params }) => {
  const admin = await requireUser(["ADMIN"]);
  const { id } = await params;
  const input = patchSchema.parse(await readJson(req));
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new HttpError(404, "User not found.");

  const removingAdmin = target.role === "ADMIN" && ((input.role && input.role !== "ADMIN") || input.active === false);
  if (removingAdmin && (await activeAdminCount(id)) === 0) throw new HttpError(409, "There must always be at least one active administrator.");
  if (id === admin.id && (input.active === false || (input.role && input.role !== "ADMIN"))) {
    throw new HttpError(409, "You cannot disable or demote your own account.");
  }

  const data: Parameters<typeof prisma.user.update>[0]["data"] = {};
  const changed: string[] = [];
  if (input.fullName !== undefined && input.fullName !== target.fullName) { data.fullName = input.fullName; changed.push("name"); }
  if (input.email !== undefined && (input.email || null) !== target.email) { data.email = input.email || null; changed.push("email"); }
  if (input.role && input.role !== target.role) { data.role = input.role; changed.push(`role → ${input.role}`); }
  if (input.active !== undefined && input.active !== target.active) { data.active = input.active; changed.push(input.active ? "enabled" : "disabled"); }
  if (input.newPassword) { data.passwordHash = await hashPassword(input.newPassword); changed.push("password reset"); }
  if (input.unlock) { data.failedLogins = 0; data.lockedUntil = null; changed.push("unlocked"); }
  if (!changed.length) return ok({ user: toSafeUser(target), unchanged: true });
  // Any security-relevant change signs the user out everywhere.
  if (data.role || data.active === false || data.passwordHash) data.tokenVersion = { increment: 1 };

  const user = await prisma.user.update({ where: { id }, data });
  await audit(prisma, { userId: admin.id, action: "UPDATE", entity: "User", entityId: id, summary: `Updated ${target.username}: ${changed.join(", ")}`, reason: input.reason || null });
  return ok({ user: toSafeUser(user) });
});

export const DELETE = route<IdCtx>(async (req, { params }) => {
  const admin = await requireUser(["ADMIN"]);
  const { id } = await params;
  const { reason } = z.object({ reason: reasonSchema }).parse(await readJson(req));
  if (id === admin.id) throw new HttpError(409, "You cannot delete your own account.");
  const target = await prisma.user.findUnique({
    where: { id },
    include: { _count: { select: { projects: true, submittedApprovals: true } } },
  });
  if (!target) throw new HttpError(404, "User not found.");
  if (target.role === "ADMIN" && target.active && (await activeAdminCount(id)) === 0) throw new HttpError(409, "There must always be at least one active administrator.");
  if (target._count.projects || target._count.submittedApprovals) {
    throw new HttpError(409, `${target.fullName} owns ${target._count.projects} project(s). Disable the account instead so the project records are kept.`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id } });
    await audit(tx, { userId: admin.id, action: "DELETE", entity: "User", entityId: id, summary: `Deleted ${target.role.toLowerCase()} account ${target.username}`, reason });
  });
  return ok({ ok: true });
});
