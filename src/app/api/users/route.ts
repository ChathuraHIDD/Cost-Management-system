import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { hashPassword, requireUser, toSafeUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { passwordSchema, usernameSchema } from "@/lib/validation";

export const GET = route(async () => {
  await requireUser(["ADMIN"]);
  const users = await prisma.user.findMany({ orderBy: [{ role: "asc" }, { createdAt: "asc" }], include: { _count: { select: { projects: true } } } });
  return ok({ users: users.map((u) => ({ ...toSafeUser(u), lockedUntil: u.lockedUntil, projectCount: u._count.projects })) });
});

const schema = z.object({
  fullName: z.string().trim().min(2).max(80),
  username: usernameSchema,
  email: z.string().trim().email().max(120).or(z.literal("")).optional(),
  role: z.enum(["ADMIN", "ENGINEER", "FINANCE"]),
  password: passwordSchema,
});

export const POST = route(async (req) => {
  const admin = await requireUser(["ADMIN"]);
  const data = schema.parse(await readJson(req));
  const taken = await prisma.user.findFirst({ where: { username: { equals: data.username, mode: "insensitive" } } });
  if (taken) throw new HttpError(409, "This username is already taken.");
  const user = await prisma.user.create({
    data: { fullName: data.fullName, username: data.username, email: data.email || null, role: data.role, passwordHash: await hashPassword(data.password) },
  });
  await audit(prisma, { userId: admin.id, action: "CREATE", entity: "User", entityId: user.id, summary: `Created ${user.role.toLowerCase()} account ${user.username}` });
  return ok({ user: toSafeUser(user) }, 201);
});
