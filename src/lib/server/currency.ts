import { getSettings } from "./settings";

export type RateInfo = { rate: number; source: "live" | "manual" | "fallback"; updatedAt: string };

let cache: { at: number; info: RateInfo } | null = null;
const TTL = 60 * 60 * 1000; // 1 hour

/** LKR per 1 USD. Live rate when enabled, otherwise the admin's manual rate. */
export async function getUsdRate(): Promise<RateInfo> {
  const settings = await getSettings();
  const manual = settings.currency.manualRate;
  if (settings.currency.mode === "manual") {
    return { rate: manual, source: "manual", updatedAt: new Date().toISOString() };
  }
  if (cache && Date.now() - cache.at < TTL) return cache.info;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(t);
    const data = (await res.json()) as { result?: string; rates?: Record<string, number>; time_last_update_utc?: string };
    const lkr = data?.rates?.LKR;
    if (data.result === "success" && typeof lkr === "number" && lkr > 0) {
      const info: RateInfo = {
        rate: lkr,
        source: "live",
        updatedAt: data.time_last_update_utc ? new Date(data.time_last_update_utc).toISOString() : new Date().toISOString(),
      };
      cache = { at: Date.now(), info };
      return info;
    }
  } catch (e) {
    console.warn("[currency] live rate unavailable, using manual rate", e);
  }
  return { rate: manual, source: "fallback", updatedAt: new Date().toISOString() };
}
