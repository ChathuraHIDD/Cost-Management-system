import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { requireUser, toSafeUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";

const schema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email("Please enter a valid email").max(120).or(z.literal("")),
});

/** Profile details. The finance director account may only change its password. */
export const PATCH = route(async (req) => {
  const user = await requireUser();
  if (user.role === "FINANCE") throw new HttpError(403, "This account's profile is managed by the administrator. You can change your password.");
  const data = schema.parse(await readJson(req));
  const updated = await prisma.user.update({ where: { id: user.id }, data: { fullName: data.fullName, email: data.email || null } });
  await audit(prisma, { userId: user.id, action: "UPDATE", entity: "User", entityId: user.id, summary: `${user.username} updated their profile` });
  return ok({ user: toSafeUser(updated) });
});
