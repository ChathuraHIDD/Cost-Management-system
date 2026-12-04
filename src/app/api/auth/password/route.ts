import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { checkPassword, hashPassword, issueSession, requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { passwordSchema } from "@/lib/validation";

const schema = z.object({ currentPassword: z.string().min(1, "Enter your current password"), newPassword: passwordSchema });

export const POST = route(async (req) => {
  const user = await requireUser();
  const { currentPassword, newPassword } = schema.parse(await readJson(req));
  if (!(await checkPassword(currentPassword, user.passwordHash))) throw new HttpError(400, "Your current password is incorrect.");
  if (currentPassword === newPassword) throw new HttpError(400, "The new password must be different from the current one.");
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword), tokenVersion: { increment: 1 } },
  });
  await issueSession(updated); // other devices are signed out, this one stays signed in
  await audit(prisma, { userId: user.id, action: "PASSWORD_CHANGE", entity: "User", entityId: user.id, summary: `${user.username} changed their password` });
  return ok({ ok: true });
});
