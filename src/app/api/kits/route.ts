import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { kitSchema } from "@/lib/validation";

export const GET = route(async () => {
  await requireUser();
  const kits = await prisma.kit.findMany({
    orderBy: { name: "asc" },
    include: { createdBy: { select: { id: true, fullName: true } } },
  });
  return ok({ kits });
});

export const POST = route(async (req) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const data = kitSchema.parse(await readJson(req));
  const clash = await prisma.kit.findFirst({ where: { name: { equals: data.name, mode: "insensitive" } } });
  if (clash) throw new HttpError(409, `A list called "${clash.name}" already exists. Choose another name or update that list.`);
  const kit = await prisma.$transaction(async (tx) => {
    const k = await tx.kit.create({ data: { ...data, createdById: user.id } });
    await audit(tx, { userId: user.id, action: "CREATE", entity: "Kit", entityId: k.id, summary: `Created system list "${k.name}" (${data.items.length} items)` });
    return k;
  });
  return ok({ kit }, 201);
});
