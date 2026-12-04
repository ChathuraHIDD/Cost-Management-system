import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { signatureSchema } from "@/lib/validation";

/** The signed-in user's saved signature (any role). */
export const GET = route(async () => {
  const user = await requireUser();
  return ok({ signatureData: user.signatureData });
});

export const PUT = route(async (req) => {
  const user = await requireUser();
  const { signatureData } = z.object({ signatureData: signatureSchema }).parse(await readJson(req));
  await prisma.user.update({ where: { id: user.id }, data: { signatureData } });
  await audit(prisma, { userId: user.id, action: "UPDATE", entity: "User", entityId: user.id, summary: `${user.username} saved a new signature` });
  return ok({ signatureData });
});

export const DELETE = route(async () => {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { signatureData: null } });
  await audit(prisma, { userId: user.id, action: "UPDATE", entity: "User", entityId: user.id, summary: `${user.username} removed their saved signature` });
  return ok({ signatureData: null });
});
