/**
 * Idempotent seed: safe to run on every deploy.
 *  - creates the admin and finance director accounts only if they do not exist (never resets passwords)
 *  - creates default settings only if missing
 *  - loads the product catalogue only when the catalogue is empty
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_SETTINGS } from "../src/lib/settings-shared";
import { PRODUCT_ROWS, SUPPLIERS, categoryFor, unitFor } from "./seed-products";

const prisma = new PrismaClient();

async function ensureUser(username: string, fullName: string, role: "ADMIN" | "FINANCE", password: string) {
  const existing = await prisma.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
  if (existing) return console.log(`• user ${username} exists`);
  await prisma.user.create({
    data: { username, fullName, role, passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log(`✓ created ${role.toLowerCase()} account "${username}"`);
}

async function main() {
  await ensureUser(process.env.SEED_ADMIN_USERNAME || "admin", "System Administrator", "ADMIN", process.env.SEED_ADMIN_PASSWORD || "admin@6");
  await ensureUser(process.env.SEED_FINANCE_USERNAME || "FinanceBL", "Lahiru", "FINANCE", process.env.SEED_FINANCE_PASSWORD || "FadminB34");

  const s = await prisma.setting.findUnique({ where: { key: "app" } });
  if (!s) {
    await prisma.setting.create({ data: { key: "app", value: DEFAULT_SETTINGS } });
    console.log("✓ default settings created");
  }

  const count = await prisma.product.count();
  if (count === 0) {
    const seen = new Set<string>();
    const data = PRODUCT_ROWS.filter(([code]) => (seen.has(code) ? false : (seen.add(code), true))).map(
      ([code, description, detail, price]) => ({
        code,
        description,
        detail,
        supplier: SUPPLIERS[code] ?? "",
        category: categoryFor(code),
        unit: unitFor(code),
        priceExclVat: price,
      }),
    );
    await prisma.product.createMany({ data });
    const created = await prisma.product.findMany({ select: { id: true, priceExclVat: true } });
    await prisma.productHistory.createMany({
      data: created.map((p) => ({ productId: p.id, action: "CREATED", newPrice: p.priceExclVat, reason: "Initial catalogue import" })),
    });
    console.log(`✓ imported ${data.length} products`);
  } else {
    console.log(`• catalogue has ${count} products`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
