import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { productSchema } from "@/lib/validation";

// Any signed-in user may read the catalogue (finance needs it to adjust approvals).
export const GET = route(async (req) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const includeArchived = url.searchParams.get("archived") === "1" && user.role !== "FINANCE";
  const products = await prisma.product.findMany({
    where: includeArchived ? {} : { archived: false },
    orderBy: [{ category: "asc" }, { code: "asc" }],
  });
  return ok({ products });
});

export const POST = route(async (req) => {
  const user = await requireUser(["ENGINEER", "ADMIN"]);
  const body = (await readJson(req)) as Record<string, unknown>;
  const data = productSchema.parse(body);
  const clash = await prisma.product.findFirst({ where: { code: { equals: data.code, mode: "insensitive" } } });
  if (clash) throw new HttpError(409, `Item code "${clash.code}" already exists${clash.archived ? " (archived — restore it instead)" : ""}.`);
  const product = await prisma.$transaction(async (tx) => {
    const p = await tx.product.create({ data });
    await tx.productHistory.create({
      data: { productId: p.id, action: "CREATED", newPrice: p.priceExclVat, changedById: user.id, reason: typeof body.reason === "string" ? body.reason.slice(0, 500) : null },
    });
    await audit(tx, { userId: user.id, action: "CREATE", entity: "Product", entityId: p.id, summary: `Added product ${p.code} — ${p.description}` });
    return p;
  });
  return ok({ product }, 201);
});
