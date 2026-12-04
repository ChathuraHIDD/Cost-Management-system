import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { hashPassword, issueSession, toSafeUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit, notify } from "@/lib/server/audit";
import { getSettings } from "@/lib/server/settings";
import { passwordSchema, usernameSchema } from "@/lib/validation";

const schema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name").max(80),
  username: usernameSchema,
  email: z.string().trim().email("Please enter a valid email").max(120).or(z.literal("")).optional(),
  password: passwordSchema,
});

export const POST = route(async (req) => {
  const settings = await getSettings();
  if (!settings.allowRegistration) throw new HttpError(403, "New registrations are currently closed. Please contact the administrator.");
  const data = schema.parse(await readJson(req));
  const taken = await prisma.user.findFirst({ where: { username: { equals: data.username, mode: "insensitive" } } });
  if (taken) throw new HttpError(409, "This username is already taken.");
  const user = await prisma.user.create({
    data: {
      fullName: data.fullName,
      username: data.username,
      email: data.email || null,
      passwordHash: await hashPassword(data.password),
      role: "ENGINEER",
      lastLoginAt: new Date(),
    },
  });
  await audit(prisma, { userId: user.id, action: "REGISTER", entity: "User", entityId: user.id, summary: `Engineer account ${user.username} registered` });
  const admins = await prisma.user.findMany({ where: { role: "ADMIN", active: true }, select: { id: true } });
  await notify(prisma, admins.map((a) => a.id), { title: "New engineer registered", body: `${user.fullName} (${user.username})`, link: "/admin/users" });
  await issueSession(user);
  return ok({ user: toSafeUser(user) }, 201);
});
