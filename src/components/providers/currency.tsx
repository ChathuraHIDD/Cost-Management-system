"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import { round2 } from "@/lib/calc";

export type Currency = "LKR" | "USD";
type RateInfo = { rate: number; source: "live" | "manual" | "fallback"; updatedAt: string };

type Ctx = {
  currency: Currency;
  setCurrency: (c: Currency) => void;
  rate: number; // LKR per USD
  rateInfo: RateInfo | null;
  /** Format an LKR amount in the selected currency. */
  fmt: (lkr: number | null | undefined, opts?: { decimals?: number; plain?: boolean }) => string;
  /** LKR → selected currency (number). */
  toDisplay: (lkr: number) => number;
  /** Selected currency → LKR (number). */
  toBase: (v: number) => number;
  symbol: string;
};

const CurrencyCtx = createContext<Ctx | null>(null);
const KEY = "bl.currency";

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>("LKR");
  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved === "USD" || saved === "LKR") setCurrencyState(saved);
  }, []);
  const setCurrency = useCallback((c: Currency) => {
    setCurrencyState(c);
    localStorage.setItem(KEY, c);
  }, []);

  const { data } = useSWR<RateInfo>("/api/rates", fetcher, { refreshInterval: 60 * 60 * 1000, revalidateOnFocus: false });
  const rate = data?.rate && data.rate > 0 ? data.rate : 0;
  // Until a rate is known, USD display is not possible: fall back to LKR silently.
  const effective: Currency = currency === "USD" && rate > 0 ? "USD" : "LKR";

  const toDisplay = useCallback((lkr: number) => (effective === "USD" ? lkr / rate : lkr), [effective, rate]);
  const toBase = useCallback((v: number) => (effective === "USD" ? round2(v * rate) : v), [effective, rate]);
  const fmt = useCallback<Ctx["fmt"]>(
    (lkr, opts) => {
      if (lkr === null || lkr === undefined || !Number.isFinite(lkr)) return "—";
      const d = opts?.decimals ?? 2;
      const v = toDisplay(lkr);
      const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
      const sign = v < 0 ? "-" : "";
      if (opts?.plain) return `${sign}${s}`;
      return effective === "USD" ? `${sign}$${s}` : `${sign}Rs ${s}`;
    },
    [toDisplay, effective],
  );

  const value = useMemo<Ctx>(
    () => ({ currency: effective, setCurrency, rate, rateInfo: data ?? null, fmt, toDisplay, toBase, symbol: effective === "USD" ? "$" : "Rs" }),
    [effective, setCurrency, rate, data, fmt, toDisplay, toBase],
  );
  return <CurrencyCtx.Provider value={value}>{children}</CurrencyCtx.Provider>;
}

export function useCurrency() {
  const c = useContext(CurrencyCtx);
  if (!c) throw new Error("useCurrency outside provider");
  return c;
}
