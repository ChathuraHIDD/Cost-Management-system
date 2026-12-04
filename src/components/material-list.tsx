"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useSWR from "swr";
import { AlertCircle, ListChecks, PackageSearch, Search, Trash2, X } from "lucide-react";
import { api, fetcher } from "@/lib/client/api";
import { cn, fmtQty } from "@/lib/format";
import { normCode, type KitItem } from "@/lib/default-kits";
import { useCurrency } from "@/components/providers/currency";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { useSession } from "@/components/providers/session";
import { Button } from "@/components/ui/button";
import { Checkbox, inputClass } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import type { CatalogProduct } from "@/components/product-picker";

export type Kit = { id: string; name: string; description: string; items: KitItem[]; createdBy: { id: string; fullName: string } | null; updatedAt: string };
export type PickEntry = { product: CatalogProduct; qty: number };

export function useKits() {
  const { data, mutate } = useSWR<{ kits: Kit[] }>("/api/kits", fetcher, { revalidateOnFocus: false });
  return { kits: data?.kits ?? [], loaded: !!data, mutate };
}

/**
 * Right-hand panel for adding many products at once: the whole catalogue, or a predefined
 * system list (5 kW, 10 kW…). Ticked items from any tab are added in one click.
 */
export function MaterialListDrawer({
  open, onClose, products, categories, onAdd, inSheet,
}: {
  open: boolean;
  onClose: () => void;
  products: CatalogProduct[];
  categories: string[];
  onAdd: (entries: PickEntry[]) => void;
  inSheet: Set<string>;
}) {
  const { fmt } = useCurrency();
  const confirm = useConfirm();
  const toast = useToast();
  const user = useSession();
  const { kits, mutate } = useKits();
  const [tab, setTab] = useState<string>("all");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [picked, setPicked] = useState<Map<string, number>>(new Map());

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // reset only when the panel opens (onClose changes identity on every parent render)
  useEffect(() => {
    if (!open) return;
    setPicked(new Map());
    setQ("");
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  const byCode = useMemo(() => {
    const m = new Map<string, CatalogProduct>();
    for (const p of products) if (!p.archived) m.set(normCode(p.code), p);
    return m;
  }, [products]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const kit = kits.find((k) => k.id === tab);
  const rows: { product: CatalogProduct; qty: number }[] = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (p: CatalogProduct) => {
      const hay = `${p.code} ${p.description} ${p.detail} ${p.supplier} ${p.category}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    };
    if (kit) {
      const seen = new Set<string>();
      const out: { product: CatalogProduct; qty: number }[] = [];
      for (const it of kit.items) {
        const p = byCode.get(normCode(it.code));
        if (!p || seen.has(p.id) || !match(p)) continue;
        seen.add(p.id);
        out.push({ product: p, qty: it.qty });
      }
      return out;
    }
    return products.filter((p) => !p.archived && (!cat || p.category === cat) && match(p)).map((p) => ({ product: p, qty: 1 }));
  }, [kit, products, byCode, q, cat]);

  const missing = useMemo(() => (kit ? kit.items.filter((it) => !byCode.has(normCode(it.code))).map((it) => it.code) : []), [kit, byCode]);

  const toggle = (id: string, qty: number, on: boolean) =>
    setPicked((m) => { const n = new Map(m); if (on) n.set(id, n.get(id) ?? qty); else n.delete(id); return n; });
  const setQty = (id: string, qty: number) => setPicked((m) => new Map(m).set(id, qty));
  const visibleAll = rows.length > 0 && rows.every((r) => picked.has(r.product.id));
  const visibleSome = rows.some((r) => picked.has(r.product.id));
  const toggleAll = (on: boolean) =>
    setPicked((m) => {
      const n = new Map(m);
      for (const r of rows) { if (on) n.set(r.product.id, n.get(r.product.id) ?? r.qty); else n.delete(r.product.id); }
      return n;
    });

  const total = [...picked].reduce((s, [id, qty]) => s + (byId.get(id)?.priceExclVat ?? 0) * qty, 0);

  const add = () => {
    const entries = [...picked].map(([id, qty]) => ({ product: byId.get(id)!, qty })).filter((e) => e.product);
    if (!entries.length) return;
    onAdd(entries);
    onClose();
  };

  const removeKit = async (k: Kit) => {
    const r = await confirm({ title: `Delete the list “${k.name}”?`, message: "Projects that already used it are not affected.", confirmText: "Delete list", tone: "danger" });
    if (!r.ok) return;
    try {
      await api(`/api/kits/${k.id}`, { method: "DELETE" });
      toast.success("List deleted", k.name);
      setTab("all");
      mutate();
    } catch (e) { toast.error(e); }
  };

  if (!open || typeof document === "undefined") return null;
  const canDelete = kit && (user.role === "ADMIN" || kit.createdBy?.id === user.id);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label="Material list">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-[620px] flex-col border-l border-line bg-surface shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold"><ListChecks className="h-4 w-4 text-brand" /> Material list</h2>
            <p className="mt-0.5 text-sm text-muted">Tick the items you need, set quantities, then add them all at once.</p>
          </div>
          <button onClick={onClose} className="-mr-2 rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        <div className="scroll-thin flex gap-1 overflow-x-auto border-b border-line px-4 pt-2" role="tablist">
          {[{ id: "all", name: "All products" }, ...kits].map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => { setTab(t.id); setQ(""); }}
              className={cn("-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", tab === t.id ? "border-brand text-brand" : "border-transparent text-muted hover:text-fg")}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="space-y-2 border-b border-line p-4">
          {kit && (
            <div className="flex flex-wrap items-start justify-between gap-2 text-xs text-muted">
              <span>{kit.description || `${kit.items.length} items`}{kit.createdBy ? ` · by ${kit.createdBy.fullName}` : ""}</span>
              {canDelete && <button onClick={() => removeKit(kit)} className="inline-flex items-center gap-1 font-semibold text-danger hover:underline"><Trash2 className="h-3.5 w-3.5" /> Delete list</button>}
            </div>
          )}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this list…" className={cn(inputClass, "pl-9")} autoFocus />
            </div>
            {!kit && (
              <select value={cat} onChange={(e) => setCat(e.target.value)} className={cn(inputClass, "w-44")} aria-label="Category">
                <option value="">All categories</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
          </div>
          {missing.length > 0 && (
            <div className="flex items-start gap-1.5 text-xs text-warning">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Not in the product list: {missing.join(", ")}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 border-b border-line bg-surface-2 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Checkbox checked={visibleAll} indeterminate={visibleSome && !visibleAll} onChange={toggleAll} label={<span>Select all ({rows.length})</span>} />
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted"><PackageSearch className="h-6 w-6" /> No products found.</div>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map(({ product: p, qty }) => {
                const on = picked.has(p.id);
                return (
                  <li key={p.id} className={cn("flex items-center gap-3 px-4 py-2", on && "bg-brand-soft/60")}>
                    <Checkbox checked={on} onChange={(v) => toggle(p.id, qty, v)} />
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => toggle(p.id, qty, !on)}>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-brand">{p.code}</span>
                        <span className="truncate text-sm font-medium">{p.description}</span>
                        {inSheet.has(p.id) && <span className="shrink-0 rounded bg-surface-2 px-1.5 text-[10px] font-semibold uppercase text-muted">In list</span>}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-muted">
                        {[p.detail, p.supplier].filter(Boolean).join(" · ") || p.category} · <span className="num">{fmt(p.priceExclVat)}</span>
                      </div>
                    </button>
                    <div className="w-24 shrink-0">
                      {on ? (
                        <NumberField value={picked.get(p.id)!} min={0.001} max={10000000} decimals={3} className="[&_input]:h-8" onChange={(v) => setQty(p.id, v && v > 0 ? v : 1)} />
                      ) : (
                        <div className="num pr-2 text-right text-xs text-muted">× {fmtQty(qty)}</div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
          <div className="text-sm">
            <b>{picked.size}</b> selected{picked.size > 0 && <span className="num text-muted"> · {fmt(total)} excl. VAT</span>}
          </div>
          <div className="flex gap-2">
            {picked.size > 0 && <Button variant="ghost" onClick={() => setPicked(new Map())}>Clear</Button>}
            <Button onClick={add} disabled={!picked.size}>Add to list</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
