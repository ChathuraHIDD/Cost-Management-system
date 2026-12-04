import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { checkPassword, requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { resetSystemData } from "../../../../../prisma/catalogue";

const schema = z.object({
  password: z.string().min(1, "Enter your password").max(200),
  confirmText: z.literal("RESET", { message: "Type RESET to confirm" }),
  resetProducts: z.boolean().default(false),
});

/**
 * Clears test data before going live. User accounts, passwords, saved signatures and system settings are kept.
 * Always removes: projects, approvals and signed documents, notifications and the audit log.
 * Optionally restores the product list and system lists to the original office versions.
 */
export const POST = route(async (req) => {
  const admin = await requireUser(["ADMIN"]);
  const input = schema.parse(await readJson(req));
  if (!(await checkPassword(input.password, admin.passwordHash))) throw new HttpError(403, "The password is not correct.");

  const counts = await prisma.$transaction(
    async (tx) => {
      const c = await resetSystemData(tx, input.resetProducts);
      await audit(tx, {
        userId: admin.id,
        action: "RESET",
        entity: "System",
        summary: `System data reset by ${admin.username}: ${c.projects} projects, ${c.approvals} approvals and ${c.notifications} notifications removed${input.resetProducts ? `; product list restored (${c.products} products)` : ""}`,
      });
      return c;
    },
    { timeout: 60_000 },
  );
  return ok(counts);
});
