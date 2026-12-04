"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, BookmarkPlus, Boxes, Calculator, CheckCircle2, FileText, ListChecks, Plus, Receipt, RotateCcw, Trash2, User, X, Zap } from "lucide-react";
import { cn, fmtQty } from "@/lib/format";
import { computeTotals, lineAmount, lineVat, newKey, parseKw, type Sheet, type SheetCharge, type SheetItem } from "@/lib/calc";
import type { AppSettings } from "@/lib/settings-shared";
import { useCurrency } from "@/components/providers/currency";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Switch, Textarea } from "@/components/ui/input";
import { MoneyField, NumberField } from "@/components/ui/number-field";
import { ProductPicker, type CatalogProduct } from "@/components/product-picker";
import { MarginOptions } from "@/components/margin-options";
import { MaterialListDrawer, useKits, type PickEntry } from "@/components/material-list";
import { useSession } from "@/components/providers/session";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/client/api";

export function emptySheet(settings: AppSettings): Sheet {
  return {
    customer: {
      customerName: "", address: "", mobile: "", inverter: "", systemSize: "", systemSizeKw: null,
      panelSize: "", noOfPanels: null, monthlyBill: null, rate: settings.payback.rate, factor: settings.payback.factor,
    },
    items: [],
    charges: settings.defaultCharges.map((c) => ({ key: newKey("c"), ...c })),
    marginPct: settings.defaultMargin,
    vatRate: settings.vatRate,
    vatOnFinal: false,
    notes: "",
  };
}

export type SheetErrors = { customerName?: string; items?: Record<string, string>; charges?: Record<string, string>; general?: string };

export function validateSheet(s: Sheet): SheetErrors | null {
  const e: SheetErrors = {};
  if (!s.customer.customerName.trim()) e.customerName = "Customer name is required";
  const items: Record<string, string> = {};
  for (const i of s.items) {
    if (!i.description.trim()) items[i.key] = "Description is required";
    else if (!i.code.trim()) items[i.key] = "Item code is required";
    else if (!(i.qty > 0)) items[i.key] = "Quantity must be greater than zero";
  }
  if (Object.keys(items).length) e.items = items;
  const charges: Record<string, string> = {};
  for (const c of s.charges) if (!c.label.trim()) charges[c.key] = "Name is required";
  if (Object.keys(charges).length) e.charges = charges;
  return Object.keys(e).length ? e : null;
}

type Props = {
  sheet: Sheet;
  onChange: (updater: (s: Sheet) => Sheet) => void;
  products: CatalogProduct[];
  settings: AppSettings;
  readOnly?: boolean;
  errors?: SheetErrors | null;
};

export function SheetEditor({ sheet, onChange, products, settings, readOnly, errors }: Props) {
  const { fmt } = useCurrency();
  const confirm = useConfirm();
  const toast = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const totals = useMemo(() => computeTotals(sheet), [sheet]);
  const catalog = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const c = sheet.customer;

  const setCustomer = (patch: Partial<Sheet["customer"]>) => onChange((s) => ({ ...s, customer: { ...s.customer, ...patch } }));
  const updateItem = (key: string, patch: Partial<SheetItem>) =>
    onChange((s) => ({ ...s, items: s.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));
  const updateCharge = (key: string, patch: Partial<SheetCharge>) =>
    onChange((s) => ({ ...s, charges: s.charges.map((x) => (x.key === key ? { ...x, ...patch } : x)) }));

  const user = useSession();
  const { kits, mutate: mutateKits } = useKits();
  const [drawer, setDrawer] = useState(false);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [kitForm, setKitForm] = useState<{ name: string; description: string } | null>(null);
  const [kitBusy, setKitBusy] = useState(false);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const highlight = (keys: string[]) => {
    setFlash(new Set(keys));
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(new Set()), 1800);
  };

  /** Adds products (or increases quantities of ones already on the sheet). Returns the affected row keys. */
  const addEntries = (entries: PickEntry[]): string[] => {
    const keys: string[] = [];
    const byProduct = new Map(sheet.items.filter((i) => i.productId).map((i) => [i.productId!, i]));
    const bump = new Map<string, number>();
    const fresh: SheetItem[] = [];
    for (const { product: p, qty } of entries) {
      const existing = byProduct.get(p.id);
      if (existing) { bump.set(existing.key, (bump.get(existing.key) ?? 0) + qty); keys.push(existing.key); continue; }
      const item: SheetItem = { key: newKey("i"), productId: p.id, code: p.code, description: p.description, detail: p.detail, supplier: p.supplier, unit: p.unit, unitPrice: p.priceExclVat, qty, vat: false };
      byProduct.set(p.id, item);
      fresh.push(item);
      keys.push(item.key);
    }
    onChange((s) => ({ ...s, items: [...s.items.map((i) => (bump.has(i.key) ? { ...i, qty: i.qty + bump.get(i.key)! } : i)), ...fresh] }));
    highlight(keys);
    return keys;
  };

  const addProduct = (p: CatalogProduct) => {
    const [key] = addEntries([{ product: p, qty: 1 }]);
    setLastAdded(key);
  };

  const addFromList = (entries: PickEntry[]) => {
    const already = entries.filter((e) => inSheet.has(e.product.id)).length;
    addEntries(entries);
    setLastAdded(null);
    toast.success(
      `${entries.length} item${entries.length === 1 ? "" : "s"} added`,
      already ? `${already} already on the sheet had their quantity increased.` : undefined,
    );
  };

  const saveKit = async () => {
    if (!kitForm) return;
    const items = sheet.items.filter((i) => i.productId).map((i) => ({ code: i.code, qty: i.qty }));
    if (!items.length) return toast.error("Only catalogue products can be saved in a list.");
    const existing = kits.find((k) => k.name.toLowerCase() === kitForm.name.trim().toLowerCase());
    if (existing) {
      const r = await confirm({ title: `Replace the list “${existing.name}”?`, message: `It will be replaced with the ${items.length} products on this sheet, for everyone.`, confirmText: "Replace list", tone: "danger" });
      if (!r.ok) return;
    }
    setKitBusy(true);
    try {
      const body = { name: kitForm.name, description: kitForm.description, items };
      if (existing) await api(`/api/kits/${existing.id}`, { method: "PUT", body });
      else await api("/api/kits", { body });
      toast.success(existing ? "List updated" : "List saved", `${kitForm.name.trim()} · ${items.length} items`);
      setKitForm(null);
      mutateKits();
    } catch (e) { toast.error(e, "Could not save the list"); } finally { setKitBusy(false); }
  };

  const addCustom = () =>
    onChange((s) => ({
      ...s,
      items: [...s.items, { key: newKey("i"), productId: null, code: "CUSTOM", description: "", detail: "", supplier: "", unit: "Nos", unitPrice: 0, qty: 1, vat: false }],
    }));

  const removeItems = async (keys: string[]) => {
    const r = await confirm({
      title: keys.length === 1 ? "Remove this item?" : `Remove ${keys.length} items?`,
      message: "The item(s) will be removed from this cost sheet. You can add them again from the catalogue.",
      confirmText: "Remove",
      tone: "danger",
    });
    if (!r.ok) return;
    const set = new Set(keys);
    onChange((s) => ({ ...s, items: s.items.filter((i) => !set.has(i.key)) }));
    setSelected((sel) => new Set([...sel].filter((k) => !set.has(k))));
  };

  const setVat = (keys: string[], vat: boolean) => {
    const set = new Set(keys);
    onChange((s) => ({ ...s, items: s.items.map((i) => (set.has(i.key) ? { ...i, vat } : i)) }));
  };

  const removeCharge = async (ch: SheetCharge) => {
    const r = await confirm({ title: `Remove “${ch.label || "charge"}”?`, confirmText: "Remove", tone: "danger" });
    if (r.ok) onChange((s) => ({ ...s, charges: s.charges.filter((x) => x.key !== ch.key) }));
  };

  const resetCharges = async () => {
    const r = await confirm({ title: "Reset additional charges?", message: "All charges will be replaced with the default list from settings." });
    if (r.ok) onChange((s) => ({ ...s, charges: settings.defaultCharges.map((x) => ({ key: newKey("c"), ...x })) }));
  };

  const updatePrice = (i: SheetItem, p: CatalogProduct) => updateItem(i.key, { unitPrice: p.priceExclVat });

  const lastItem = lastAdded ? sheet.items.find((i) => i.key === lastAdded) : undefined;
  const inSheet = useMemo(() => new Set(sheet.items.map((i) => i.productId).filter((x): x is string => !!x)), [sheet.items]);
  const allKeys = sheet.items.map((i) => i.key);
  const selectedKeys = allKeys.filter((k) => selected.has(k));
  const allSelected = allKeys.length > 0 && selectedKeys.length === allKeys.length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        {/* Customer & system */}
        <Card>
          <CardHeader icon={<User className="h-4 w-4" />} title="Customer & system details" subtitle="Who the system is for and what is being installed" />
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Customer name" required error={errors?.customerName} className="lg:col-span-1">
              <Input value={c.customerName} disabled={readOnly} maxLength={120} onChange={(e) => setCustomer({ customerName: e.target.value })} placeholder="e.g. Navin Pieris" className={errors?.customerName ? "border-danger" : ""} />
            </Field>
            <Field label="Mobile number">
              <Input value={c.mobile} disabled={readOnly} maxLength={40} inputMode="tel" onChange={(e) => setCustomer({ mobile: e.target.value })} placeholder="07X XXX XXXX" />
            </Field>
            <Field label="Address" className="sm:col-span-2 lg:col-span-1">
              <Input value={c.address} disabled={readOnly} maxLength={300} onChange={(e) => setCustomer({ address: e.target.value })} />
            </Field>
            <Field label="Inverter">
              <Input value={c.inverter} disabled={readOnly} maxLength={120} onChange={(e) => setCustomer({ inverter: e.target.value })} placeholder="e.g. Goodwe" />
            </Field>
            <Field label="System size" hint="e.g. 5kW + 5kWh">
              <Input
                value={c.systemSize}
                disabled={readOnly}
                maxLength={80}
                onChange={(e) => {
                  const text = e.target.value;
                  const kw = parseKw(text);
                  setCustomer({ systemSize: text, ...(kw !== null ? { systemSizeKw: kw } : {}) });
                }}
              />
            </Field>
            <Field label="Capacity (kW)" hint="Used for the payback estimate">
              <NumberField value={c.systemSizeKw} allowEmpty min={0} max={100000} decimals={2} suffix="kW" disabled={readOnly} onChange={(v) => setCustomer({ systemSizeKw: v })} />
            </Field>
            <Field label="Panel size">
              <Input value={c.panelSize} disabled={readOnly} maxLength={80} onChange={(e) => setCustomer({ panelSize: e.target.value })} placeholder="e.g. 630Wp" />
            </Field>
            <Field label="No. of panels">
              <NumberField value={c.noOfPanels} allowEmpty min={0} max={1000000} decimals={0} disabled={readOnly} onChange={(v) => setCustomer({ noOfPanels: v === null ? null : Math.round(v) })} />
            </Field>
            <Field label="Monthly electricity bill">
              <MoneyField value={c.monthlyBill} allowEmpty disabled={readOnly} onChange={(v) => setCustomer({ monthlyBill: v })} />
            </Field>
            <Field label="Rate per unit (LKR)" hint="Tariff used for savings">
              <NumberField value={c.rate} min={0} max={1000000} decimals={2} prefix="Rs" disabled={readOnly} onChange={(v) => setCustomer({ rate: v ?? 0 })} />
            </Field>
            <Field label="Factor (units / kW / month)">
              <NumberField value={c.factor} min={0} max={10000} decimals={2} disabled={readOnly} onChange={(v) => setCustomer({ factor: v ?? 0 })} />
            </Field>
          </div>
        </Card>

        {/* Items */}
        <Card>
          <CardHeader
            icon={<Boxes className="h-4 w-4" />}
            title="Bill of materials"
            subtitle={`${sheet.items.length} item${sheet.items.length === 1 ? "" : "s"} · prices exclude VAT unless VAT is ticked`}
            actions={!readOnly && (
              <>
                {user.role !== "FINANCE" && sheet.items.some((i) => i.productId) && (
                  <Button variant="ghost" size="sm" onClick={() => setKitForm({ name: "", description: "" })} title="Save these products as a reusable system list">
                    <BookmarkPlus className="h-4 w-4" /> Save as list
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={addCustom}>
                  <Plus className="h-4 w-4" /> Custom item
                </Button>
              </>
            )}
          />
          {!readOnly && (
            <div className="border-b border-line p-4">
              <ProductPicker products={products} onPick={addProduct} categories={settings.categories}>
                <Button variant="outline" className="shrink-0" onClick={() => setDrawer(true)}>
                  <ListChecks className="h-4 w-4" /> Material list
                </Button>
              </ProductPicker>
              {lastItem && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  <span className="min-w-0 flex-1 truncate">
                    Added <span className="font-mono text-xs font-semibold text-brand">{lastItem.code}</span> {lastItem.description}
                  </span>
                  <span className="text-xs text-muted">Qty</span>
                  <div className="w-24"><NumberField value={lastItem.qty} min={0.001} max={10000000} decimals={3} className="[&_input]:h-8" onChange={(v) => updateItem(lastItem.key, { qty: v ?? 1 })} /></div>
                  <span className="num w-28 text-right font-semibold">{fmt(lineAmount(lastItem) + lineVat(lastItem, sheet.vatRate))}</span>
                  <button className="rounded p-1 text-muted hover:text-fg" onClick={() => setLastAdded(null)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
                </div>
              )}
            </div>
          )}
          {!readOnly && selectedKeys.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-brand-soft px-4 py-2.5 text-sm">
              <span className="font-medium">{selectedKeys.length} selected</span>
              <span className="mx-1 h-4 w-px bg-line-strong" />
              <Button size="sm" variant="outline" onClick={() => setVat(selectedKeys, true)}>Add {sheet.vatRate}% VAT</Button>
              <Button size="sm" variant="outline" onClick={() => setVat(selectedKeys, false)}>Remove VAT</Button>
              <Button size="sm" variant="outline" className="text-danger" onClick={() => removeItems(selectedKeys)}>
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
              <button className="ml-auto text-xs font-medium text-muted hover:text-fg" onClick={() => setSelected(new Set())}>Clear selection</button>
            </div>
          )}
          {sheet.items.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-muted">
              No items yet. {readOnly ? "" : "Search the catalogue above to add products."}
            </div>
          ) : (
            <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {!readOnly && (
                      <th className="w-10 px-4 py-2.5">
                        <Checkbox checked={allSelected} indeterminate={selectedKeys.length > 0 && !allSelected} onChange={(v) => setSelected(v ? new Set(allKeys) : new Set())} />
                      </th>
                    )}
                    <th className="w-8 px-2 py-2.5">#</th>
                    <th className="px-2 py-2.5">Item</th>
                    <th className="w-36 px-2 py-2.5 text-right">Unit price</th>
                    <th className="w-20 px-2 py-2.5 text-right">Qty</th>
                    <th className="w-12 px-1 py-2.5 text-center">VAT</th>
                    <th className="w-32 px-2 py-2.5 text-right">Amount</th>
                    {!readOnly && <th className="w-10 px-2 py-2.5" />}
                  </tr>
                </thead>
                <tbody>
                  {sheet.items.map((i, idx) => {
                    const catalogP = i.productId ? catalog.get(i.productId) : undefined;
                    const drift = catalogP && Math.abs(catalogP.priceExclVat - i.unitPrice) > 0.004;
                    const err = errors?.items?.[i.key];
                    const custom = !i.productId;
                    return (
                      <tr key={i.key} className={cn("border-b border-line align-top transition-colors duration-700 last:border-0", selected.has(i.key) && "bg-brand-soft/60", flash.has(i.key) && "bg-success-soft", err && "bg-danger-soft")}>
                        {!readOnly && (
                          <td className="px-4 py-3">
                            <Checkbox checked={selected.has(i.key)} onChange={(v) => setSelected((s) => { const n = new Set(s); if (v) n.add(i.key); else n.delete(i.key); return n; })} />
                          </td>
                        )}
                        <td className="num px-2 py-3 text-muted">{idx + 1}</td>
                        <td className="px-2 py-2.5">
                          {custom && !readOnly ? (
                            <div className="grid gap-1.5 sm:grid-cols-[110px_1fr]">
                              <Input value={i.code} maxLength={60} className="h-8 font-mono text-xs" placeholder="Code" onChange={(e) => updateItem(i.key, { code: e.target.value })} />
                              <Input value={i.description} maxLength={200} className={cn("h-8", err && "border-danger")} placeholder="Description (required)" onChange={(e) => updateItem(i.key, { description: e.target.value })} />
                              <Input value={i.detail} maxLength={120} className="h-8 text-xs" placeholder="Brand / detail" onChange={(e) => updateItem(i.key, { detail: e.target.value })} />
                              <Input value={i.supplier} maxLength={120} className="h-8 text-xs" placeholder="Supplier" onChange={(e) => updateItem(i.key, { supplier: e.target.value })} />
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[11px] font-semibold text-brand">{i.code}</span>
                                <span className="font-medium">{i.description}</span>
                                {custom && <span className="rounded bg-surface-2 px-1.5 text-[10px] font-semibold uppercase text-muted">Custom</span>}
                              </div>
                              <div className="mt-0.5 text-xs text-muted">{[i.detail, i.supplier, i.unit !== "Nos" ? `per ${i.unit}` : ""].filter(Boolean).join(" · ") || "—"}</div>
                            </>
                          )}
                          {drift && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-warning">
                              <AlertCircle className="h-3.5 w-3.5" /> Catalogue price is now {fmt(catalogP!.priceExclVat)}
                              {!readOnly && (
                                <button className="font-semibold underline" onClick={() => updatePrice(i, catalogP!)}>Use it</button>
                              )}
                            </div>
                          )}
                          {err && <div className="mt-1 text-xs text-danger">{err}</div>}
                        </td>
                        <td className="px-2 py-2.5">
                          {readOnly ? <div className="num py-1 text-right">{fmt(i.unitPrice)}</div> : <MoneyField value={i.unitPrice} className="[&_input]:h-9" onChange={(v) => updateItem(i.key, { unitPrice: v ?? 0 })} />}
                        </td>
                        <td className="px-2 py-2.5">
                          {readOnly ? <div className="num py-1 text-right">{fmtQty(i.qty)}</div> : (
                            <NumberField value={i.qty} min={0.001} max={10000000} decimals={3} className="[&_input]:h-9" onChange={(v) => updateItem(i.key, { qty: v ?? 1 })} />
                          )}
                        </td>
                        <td className="px-1 py-3 text-center">
                          <Checkbox checked={i.vat} disabled={readOnly} onChange={(v) => updateItem(i.key, { vat: v })} />
                        </td>
                        <td className="num whitespace-nowrap px-2 py-3 text-right">
                          <div className="font-semibold">{fmt(lineAmount(i) + lineVat(i, sheet.vatRate))}</div>
                          {i.vat && <div className="text-[11px] text-muted">incl. VAT {fmt(lineVat(i, sheet.vatRate))}</div>}
                        </td>
                        {!readOnly && (
                          <td className="px-2 py-2.5">
                            <button className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger" onClick={() => removeItems([i.key])} aria-label={`Remove ${i.code}`}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {sheet.items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2 px-5 py-3 text-sm">
              {!readOnly ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setVat(allKeys, true)}>VAT on all items</Button>
                  <Button size="sm" variant="ghost" onClick={() => setVat(allKeys, false)}>Clear all VAT</Button>
                </div>
              ) : <span />}
              <div className="num flex flex-wrap gap-x-6 gap-y-1">
                <span className="text-muted">Excl. VAT <b className="text-fg">{fmt(totals.materialExVat)}</b></span>
                <span className="text-muted">VAT <b className="text-fg">{fmt(totals.materialVat)}</b></span>
                <span className="text-muted">Materials <b className="text-fg">{fmt(totals.materialIncVat)}</b></span>
              </div>
            </div>
          )}
        </Card>

        {/* Charges */}
        <Card>
          <CardHeader
            icon={<Receipt className="h-4 w-4" />}
            title="Additional charges"
            subtitle="Installation, transport, approvals and other project costs"
            actions={!readOnly && (
              <>
                <Button size="sm" variant="ghost" onClick={resetCharges}><RotateCcw className="h-3.5 w-3.5" /> Defaults</Button>
                <Button size="sm" variant="outline" onClick={() => onChange((s) => ({ ...s, charges: [...s.charges, { key: newKey("c"), code: "", label: "", amount: 0 }] }))}>
                  <Plus className="h-4 w-4" /> Add charge
                </Button>
              </>
            )}
          />
          <div className="divide-y divide-line">
            {sheet.charges.length === 0 && <div className="px-5 py-8 text-center text-sm text-muted">No additional charges.</div>}
            {sheet.charges.map((ch) => (
              <div key={ch.key} className="grid grid-cols-[1fr_170px_auto] items-center gap-3 px-5 py-2.5 sm:grid-cols-[110px_1fr_190px_auto]">
                <Input value={ch.code} disabled={readOnly} maxLength={30} placeholder="Code" className="hidden h-9 font-mono text-xs sm:block" onChange={(e) => updateCharge(ch.key, { code: e.target.value })} />
                <div>
                  <Input value={ch.label} disabled={readOnly} maxLength={80} placeholder="Charge name" className={cn("h-9", errors?.charges?.[ch.key] && "border-danger")} onChange={(e) => updateCharge(ch.key, { label: e.target.value })} />
                </div>
                <MoneyField value={ch.amount} disabled={readOnly} className="[&_input]:h-9" onChange={(v) => updateCharge(ch.key, { amount: v ?? 0 })} />
                {!readOnly ? (
                  <button className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger" onClick={() => removeCharge(ch)} aria-label="Remove charge">
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : <span className="w-8" />}
              </div>
            ))}
          </div>
          <div className="flex justify-end border-t border-line bg-surface-2 px-5 py-3 text-sm">
            <span className="num text-muted">Total additional charges <b className="ml-2 text-fg">{fmt(totals.additionalCharges)}</b></span>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<FileText className="h-4 w-4" />} title="Notes" subtitle="Shown on the cost report" />
          <div className="p-5">
            <Textarea value={sheet.notes} disabled={readOnly} rows={3} maxLength={4000} placeholder="Scope, assumptions, warranty terms…" onChange={(e) => onChange((s) => ({ ...s, notes: e.target.value }))} />
          </div>
        </Card>
      </div>

      {!readOnly && (
        <MaterialListDrawer open={drawer} onClose={() => setDrawer(false)} products={products} categories={settings.categories} onAdd={addFromList} inSheet={inSheet} />
      )}
      <Modal
        open={!!kitForm}
        onClose={() => setKitForm(null)}
        title="Save as system list"
        subtitle="Saves the catalogue products and quantities on this sheet so anyone can reuse them from Material list."
        footer={<><Button variant="outline" onClick={() => setKitForm(null)}>Cancel</Button><Button onClick={saveKit} loading={kitBusy} disabled={!kitForm || kitForm.name.trim().length < 2}><BookmarkPlus className="h-4 w-4" /> Save list</Button></>}
      >
        {kitForm && (
          <div className="space-y-4">
            <Field label="List name" required hint={kits.length ? `Existing: ${kits.map((k) => k.name).join(", ")}. Use the same name to replace a list.` : undefined}>
              <Input value={kitForm.name} maxLength={60} placeholder="e.g. 8 kW Huawei hybrid" onChange={(e) => setKitForm({ ...kitForm, name: e.target.value })} data-autofocus />
            </Field>
            <Field label="Description (optional)">
              <Input value={kitForm.description} maxLength={300} onChange={(e) => setKitForm({ ...kitForm, description: e.target.value })} />
            </Field>
            <p className="text-xs text-muted">{sheet.items.filter((i) => i.productId).length} products will be saved. Custom items are not included.</p>
          </div>
        )}
      </Modal>

      {/* Pricing summary */}
      <aside className="space-y-6 xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader icon={<Calculator className="h-4 w-4" />} title="Final cost calculator" subtitle="Choose the gross-profit margin" />
          <div className="p-4">
            <MarginOptions compact cost={totals.totalCost} value={sheet.marginPct} options={settings.marginOptions} disabled={readOnly} onChange={(m) => onChange((s) => ({ ...s, marginPct: m }))} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Project summary" subtitle={`Margin ${sheet.marginPct}% · VAT ${sheet.vatRate}%`} />
          <dl className="num divide-y divide-line text-sm">
            <Row label="Material cost (excl. VAT)" value={fmt(totals.materialExVat)} />
            <Row label="VAT on materials" value={fmt(totals.materialVat)} />
            <Row label="Material cost (incl. VAT)" value={fmt(totals.materialIncVat)} />
            <Row label="Additional charges" value={fmt(totals.additionalCharges)} />
            <Row label="Total cost" value={fmt(totals.totalCost)} strong />
            <Row label={`Profit (${sheet.marginPct}% margin)`} value={fmt(totals.profit)} tone="success" />
            <Row label="Selling price" value={fmt(totals.sellingPrice)} strong />
            <div className="px-5 py-3">
              <Switch
                checked={sheet.vatOnFinal}
                disabled={readOnly}
                onChange={(v) => onChange((s) => ({ ...s, vatOnFinal: v }))}
                label={<span className="text-sm">Add {sheet.vatRate}% VAT to final price</span>}
              />
            </div>
            {sheet.vatOnFinal && <Row label={`VAT (${sheet.vatRate}%)`} value={fmt(totals.finalVat)} />}
          </dl>
          <div className="brand-gradient rounded-b-xl px-5 py-4 text-white">
            <div className="text-xs font-medium uppercase tracking-wider opacity-90">Final price {sheet.vatOnFinal ? "(incl. VAT)" : ""}</div>
            <div className="num mt-1 text-2xl font-bold tracking-tight">{fmt(totals.grandTotal)}</div>
          </div>
        </Card>
        <Card>
          <CardHeader icon={<Zap className="h-4 w-4" />} title="Payback estimate" />
          <dl className="num divide-y divide-line text-sm">
            <Row label="Monthly generation" value={totals.monthlyUnits !== null ? `${fmtQty(totals.monthlyUnits)} units` : "—"} />
            <Row label="Monthly saving" value={fmt(totals.monthlySaving)} />
            <Row label="Annual saving" value={fmt(totals.annualSaving)} />
            <Row label="Payback period" value={totals.paybackYears !== null ? `${totals.paybackYears.toFixed(1)} years` : "—"} strong />
          </dl>
          {totals.monthlyUnits === null && <p className="px-5 pb-4 text-xs text-muted">Enter the capacity (kW) to estimate payback.</p>}
        </Card>
      </aside>
    </div>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "success" }) {
  return (
    <div className={cn("flex items-center justify-between gap-4 px-5 py-2.5", strong && "bg-surface-2")}>
      <dt className={cn("text-muted", strong && "font-medium text-fg")}>{label}</dt>
      <dd className={cn(strong ? "font-semibold" : "font-medium", tone === "success" && "text-success")}>{value}</dd>
    </div>
  );
}
