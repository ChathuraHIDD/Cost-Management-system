import { prisma } from "./db";
import { DEFAULT_SETTINGS, withDefaults, type AppSettings } from "../settings-shared";

export const SETTINGS_KEY = "app";

export async function getSettings(): Promise<AppSettings> {
  const row = await prisma.setting.findUnique({ where: { key: SETTINGS_KEY } });
  return row ? withDefaults(row.value as Partial<AppSettings>) : DEFAULT_SETTINGS;
}
