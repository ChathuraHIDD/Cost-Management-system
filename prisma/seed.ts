/**
 * Idempotent seed: safe to run on every deploy.
 *  - creates the admin and finance director accounts only if they do not exist (never resets passwords)
 *  - creates default settings only if missing
 *  - loads the product catalogue only when the catalogue is empty
 *  - creates the predefined 5 kW / 10 kW system lists if missing
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_SETTINGS } from "../src/lib/settings-shared";
import { ensureDefaultKits, importDefaultCatalogue } from "./catalogue";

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
  if (count === 0) console.log(`✓ imported ${await importDefaultCatalogue(prisma)} products`);
  else console.log(`• catalogue has ${count} products`);

  const kits = await ensureDefaultKits(prisma);
  if (kits) console.log(`✓ created ${kits} system lists`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
