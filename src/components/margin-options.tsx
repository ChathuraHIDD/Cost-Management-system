"use client";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/format";
import { MAX_MARGIN, marginOption } from "@/lib/calc";
import { useCurrency } from "@/components/providers/currency";
import { NumberField } from "@/components/ui/number-field";

/**
 * GP-margin options (default 20 / 25 / 30 % plus a custom margin).
 * Selling price = cost / (1 − margin). Every option previews its price and profit.
 */
export function MarginOptions({
  cost, value, onChange, options, disabled, compact,
}: { cost: number; value: number; onChange: (m: number) => void; options: number[]; disabled?: boolean; compact?: boolean }) {
  const { fmt } = useCurrency();
  const isPreset = options.includes(value);
  const [custom, setCustom] = useState<number | null>(isPreset ? null : value);
  useEffect(() => {
    if (!options.includes(value)) setCustom(value);
  }, [value, options]);

  const card = (m: number, label: string, selected: boolean, onClick?: () => void, extra?: React.ReactNode) => {
    const o = marginOption(cost, m);
    return (
      <div
        key={label}
        role="radio"
        aria-checked={selected}
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && onClick?.()}
        onKeyDown={(e) => { if (!disabled && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onClick?.(); } }}
        className={cn(
          "relative rounded-xl border p-3.5 text-left transition",
          selected ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-line bg-surface hover:border-line-strong",
          disabled ? "cursor-default" : "cursor-pointer",
        )}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full border", selected ? "border-brand bg-brand text-white" : "border-line-strong")}>
            {selected && <Check className="h-3 w-3" strokeWidth={3} />}
          </span>
        </div>
        {extra ?? <div className="num mt-1 text-lg font-semibold">{m.toFixed(1)}%</div>}
        <dl className={cn("mt-2 text-xs", compact ? "space-y-1.5" : "space-y-1")}>
          <div className={cn(compact ? "" : "flex justify-between gap-2")}><dt className="text-muted">Sales price</dt><dd className="num font-semibold">{fmt(o.sellingPrice, { decimals: 0 })}</dd></div>
          <div className={cn(compact ? "" : "flex justify-between gap-2")}><dt className="text-muted">Profit</dt><dd className="num font-medium text-success">{fmt(o.profit, { decimals: 0 })}</dd></div>
          {!compact && <div className="flex justify-between gap-2"><dt className="text-muted">Markup</dt><dd className="num">{o.markupPct.toFixed(2)}%</dd></div>}
        </dl>
      </div>
    );
  };

  return (
    <div role="radiogroup" className={cn("grid gap-3", compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4")}>
      {options.map((m, i) => card(m, `Option ${i + 1}`, value === m, () => onChange(m)))}
      {card(
        custom ?? 0,
        "Custom",
        !isPreset,
        () => custom !== null && onChange(custom),
        <div className="mt-1" onClick={(e) => e.stopPropagation()}>
          <NumberField
            value={custom}
            allowEmpty
            min={0}
            max={MAX_MARGIN}
            decimals={2}
            suffix="%"
            disabled={disabled}
            placeholder="e.g. 22.5"
            className="[&_input]:h-8 [&_input]:text-base [&_input]:font-semibold"
            onChange={(v) => {
              setCustom(v);
              if (v !== null && v >= 0 && v <= MAX_MARGIN) onChange(v);
            }}
          />
        </div>,
      )}
    </div>
  );
}
