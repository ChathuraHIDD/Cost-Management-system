import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { checkPassword, issueSession, toSafeUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";

const schema = z.object({ username: z.string().trim().min(1).max(60), password: z.string().min(1).max(200) });
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export const POST = route(async (req) => {
  const { username, password } = schema.parse(await readJson(req));
  const user = await prisma.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
  const generic = new HttpError(401, "Incorrect username or password.");
  if (!user) {
    await checkPassword(password, "$2b$12$vSxyc6WNl5DT5g9Ur0h1Qu1kuPKKRF8UfgUWuWBJ8pMoO4fGTpVuu"); // equalise timing
    throw generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    throw new HttpError(423, `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"} or contact the administrator.`);
  }
  const valid = await checkPassword(password, user.passwordHash);
  if (!valid) {
    const fails = user.failedLogins + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLogins: fails >= MAX_ATTEMPTS ? 0 : fails,
        lockedUntil: fails >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60000) : null,
      },
    });
    if (fails >= MAX_ATTEMPTS) await audit(prisma, { userId: user.id, action: "LOCKED", entity: "User", entityId: user.id, summary: `Account ${user.username} locked after ${MAX_ATTEMPTS} failed sign-in attempts` });
    throw generic;
  }
  if (!user.active) throw new HttpError(403, "This account has been disabled. Please contact the administrator.");
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await issueSession(updated);
  await audit(prisma, { userId: user.id, action: "LOGIN", entity: "User", entityId: user.id, summary: `${user.username} signed in` });
  return ok({ user: toSafeUser(updated) });
});
