"use client";
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/format";
import { inputClass } from "./input";
import { useCurrency } from "@/components/providers/currency";
import { round2 } from "@/lib/calc";

type Base = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max">;

function toText(v: number | null, decimals?: number, pretty = false) {
  if (v === null || !Number.isFinite(v)) return "";
  const n = decimals === undefined ? v : Number(v.toFixed(decimals));
  return pretty ? n.toLocaleString("en-US", { maximumFractionDigits: decimals ?? 6 }) : String(n);
}

function parse(text: string): number | null {
  const t = text.replace(/,/g, "").trim();
  if (t === "" || t === "-" || t === ".") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Numeric input that keeps the user's typed text while focused and only commits valid numbers.
 * Out-of-range values are clamped on blur.
 */
export function NumberField({
  value, onChange, min, max, decimals, allowEmpty = false, prefix, suffix, className, invalid, ...rest
}: Base & {
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  decimals?: number;
  allowEmpty?: boolean;
  prefix?: string;
  suffix?: string;
  invalid?: boolean;
}) {
  const [text, setText] = useState(() => toText(value, decimals, true));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(toText(value, decimals, true));
  }, [value, decimals]);

  const commit = (t: string, final: boolean) => {
    const n = parse(t);
    if (n === null) {
      if (allowEmpty) onChange(null);
      else if (final) {
        const fallback = min !== undefined && min > 0 ? min : 0;
        onChange(fallback);
        setText(toText(fallback, decimals));
      }
      return;
    }
    if (Number.isNaN(n)) {
      if (final) setText(toText(value, decimals));
      return;
    }
    let v = decimals !== undefined ? Number(n.toFixed(decimals)) : n;
    if (final) {
      if (min !== undefined && v < min) v = min;
      if (max !== undefined && v > max) v = max;
      setText(toText(v, decimals));
    } else if ((min !== undefined && v < min) || (max !== undefined && v > max)) {
      return; // wait for blur to clamp
    }
    if (v !== value) onChange(v);
  };

  return (
    <div className={cn("relative", className)}>
      {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">{prefix}</span>}
      <input
        {...rest}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onFocus={(e) => {
          focused.current = true;
          const el = e.currentTarget;
          setText(toText(value, decimals));
          requestAnimationFrame(() => el.select());
          rest.onFocus?.(e);
        }}
        onChange={(e) => {
          const t = e.target.value;
          if (!/^-?[\d,]*\.?\d*$/.test(t)) return;
          setText(t);
          commit(t, false);
        }}
        onBlur={(e) => {
          focused.current = false;
          commit(text, true);
          setText((t) => {
            const n = parse(t);
            return n === null || Number.isNaN(n) ? t : toText(n, decimals, true);
          });
          rest.onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          rest.onKeyDown?.(e);
        }}
        className={cn(inputClass, "num text-right", prefix && "pl-10", suffix && "pr-9", invalid && "border-danger focus:border-danger focus:ring-danger/20")}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
    </div>
  );
}

/**
 * Money input. The stored value is always LKR; the field shows and accepts the user's selected
 * currency. The LKR value is only rewritten when the user actually edits the field, so switching
 * currency never introduces rounding drift.
 */
export function MoneyField({ value, onChange, allowEmpty, ...rest }: Base & { value: number | null; onChange: (lkr: number | null) => void; allowEmpty?: boolean; invalid?: boolean }) {
  const { currency, toDisplay, toBase, symbol } = useCurrency();
  const shown = value === null ? null : round2(toDisplay(value));
  return (
    <NumberField
      {...rest}
      key={currency}
      value={shown}
      decimals={2}
      min={0}
      max={1e11}
      allowEmpty={allowEmpty}
      prefix={symbol}
      onChange={(v) => {
        if (v === null) return onChange(null);
        if (v === shown) return;
        onChange(currency === "LKR" ? v : toBase(v));
      }}
    />
  );
}
