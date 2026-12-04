import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, readJson, route } from "@/lib/server/http";
import { audit } from "@/lib/server/audit";
import { SETTINGS_KEY, getSettings } from "@/lib/server/settings";
import { settingsSchema } from "@/lib/settings-shared";

export const GET = route(async () => {
  await requireUser();
  return ok({ settings: await getSettings() });
});

export const PUT = route(async (req) => {
  const user = await requireUser(["ADMIN"]);
  const settings = settingsSchema.parse(await readJson(req));
  if (settings.defaultMargin >= 100) throw new HttpError(400, "Invalid default margin.");
  const codes = settings.defaultCharges.map((c) => c.code.toUpperCase());
  if (new Set(codes).size !== codes.length) throw new HttpError(400, "Additional charge codes must be unique.");
  settings.marginOptions = [...new Set(settings.marginOptions)].sort((a, b) => a - b);
  settings.categories = [...new Set(settings.categories)];
  await prisma.setting.upsert({ where: { key: SETTINGS_KEY }, create: { key: SETTINGS_KEY, value: settings }, update: { value: settings } });
  await audit(prisma, { userId: user.id, action: "UPDATE", entity: "Settings", summary: "Updated system settings" });
  return ok({ settings });
});
