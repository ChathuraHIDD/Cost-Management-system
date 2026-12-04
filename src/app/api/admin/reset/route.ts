import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { checkPassword, requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { ensureDefaultKits, importDefaultCatalogue } from "../../../../../prisma/catalogue";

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
      const notifications = await tx.notification.deleteMany({});
      const approvals = await tx.approvalRequest.deleteMany({});
      await tx.projectItem.deleteMany({});
      const projects = await tx.project.deleteMany({});
      await tx.auditLog.deleteMany({});
      // project reference numbers start again from 0001
      await tx.$executeRawUnsafe(`ALTER SEQUENCE "Project_seq_seq" RESTART WITH 1`);

      let products = 0;
      if (input.resetProducts) {
        await tx.productHistory.deleteMany({});
        await tx.product.deleteMany({});
        products = await importDefaultCatalogue(tx);
        await tx.kit.deleteMany({});
        await ensureDefaultKits(tx);
      }

      await audit(tx, {
        userId: admin.id,
        action: "RESET",
        entity: "System",
        summary: `System data reset by ${admin.username}: ${projects.count} projects, ${approvals.count} approvals and ${notifications.count} notifications removed${input.resetProducts ? `; product list restored (${products} products)` : ""}`,
      });
      return { projects: projects.count, approvals: approvals.count, notifications: notifications.count, products };
    },
    { timeout: 60_000 },
  );
  return ok(counts);
});
