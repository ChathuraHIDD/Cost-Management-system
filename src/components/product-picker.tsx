"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Plus, PackageSearch } from "lucide-react";
import { cn } from "@/lib/format";
import { useCurrency } from "@/components/providers/currency";
import { inputClass } from "@/components/ui/input";

export type CatalogProduct = {
  id: string;
  code: string;
  description: string;
  detail: string;
  supplier: string;
  category: string;
  unit: string;
  priceExclVat: number;
  archived?: boolean;
  updatedAt?: string;
  createdAt?: string;
};

function score(p: CatalogProduct, terms: string[]): number {
  const code = p.code.toLowerCase();
  const desc = p.description.toLowerCase();
  const hay = `${code} ${desc} ${p.detail.toLowerCase()} ${p.supplier.toLowerCase()} ${p.category.toLowerCase()}`;
  let s = 0;
  for (const t of terms) {
    if (!hay.includes(t)) return -1;
    if (code === t) s += 100;
    else if (code.startsWith(t)) s += 40;
    else if (desc.startsWith(t)) s += 25;
    else if (new RegExp(`(^|[\\s(/-])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(desc)) s += 20;
    else if (code.includes(t)) s += 15;
    else s += 5;
  }
  return s;
}

/** Searchable product dropdown with keyboard navigation and category filter. */
export function ProductPicker({ products, onPick, categories, disabled, children }: { products: CatalogProduct[]; onPick: (p: CatalogProduct) => void; categories: string[]; disabled?: boolean; children?: React.ReactNode }) {
  const { fmt } = useCurrency();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const pool = products.filter((p) => !p.archived && (!cat || p.category === cat));
    if (!terms.length) return pool.slice(0, 80);
    return pool
      .map((p) => ({ p, s: score(p, terms) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s || a.p.description.length - b.p.description.length || a.p.code.localeCompare(b.p.code))
      .slice(0, 80)
      .map((x) => x.p);
  }, [products, q, cat]);

  useEffect(() => setActive(0), [q, cat]);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // Close after each pick so the added row is visible; typing again reopens the list.
  const pick = (p: CatalogProduct) => {
    onPick(p);
    setQ("");
    setActive(0);
    setOpen(false);
    input.current?.focus();
  };

  return (
    <div ref={box} className="relative flex w-full flex-col gap-2 sm:flex-row">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          ref={input}
          disabled={disabled}
          value={q}
          placeholder="Search products by code, name, brand or supplier…"
          className={cn(inputClass, "pl-9")}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, results.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === "Enter") { e.preventDefault(); if (open && results[active]) pick(results[active]); }
            else if (e.key === "Escape") setOpen(false);
          }}
          role="combobox"
          aria-expanded={open}
          aria-controls="product-results"
        />
      </div>
      <select disabled={disabled} value={cat} onChange={(e) => { setCat(e.target.value); setOpen(true); }} className={cn(inputClass, "sm:w-56")} aria-label="Filter by category">
        <option value="">All categories</option>
        {categories.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      {children}

      {open && !disabled && (
        <div ref={list} id="product-results" role="listbox" className="scroll-thin absolute left-0 right-0 top-full z-40 mt-1.5 max-h-96 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-2xl">
          {results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted">
              <PackageSearch className="h-6 w-6" />
              No products match “{q}”.
            </div>
          ) : (
            results.map((p, i) => (
              <button
                key={p.id}
                type="button"
                data-idx={i}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left", i === active ? "bg-brand-soft" : "hover:bg-surface-2")}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-brand">{p.code}</span>
                    <span className="truncate text-sm font-medium">{p.description}</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted">
                    {[p.detail, p.supplier, p.category].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="num shrink-0 text-right text-sm font-semibold">{fmt(p.priceExclVat)}</div>
                <Plus className="h-4 w-4 shrink-0 text-muted" />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
