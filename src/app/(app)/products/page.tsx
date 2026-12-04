"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { ArchiveRestore, Download, FileUp, History, Package, Pencil, Plus, Printer, Search, Trash2 } from "lucide-react";
import { api, fetcher } from "@/lib/client/api";
import { cn, downloadCsv, fmtDate } from "@/lib/format";
import { round2 } from "@/lib/calc";
import { ACTION_LABEL, ACTION_TONE } from "@/lib/labels";
import { useProducts } from "@/lib/client/hooks";
import { useSettings } from "@/components/providers/settings";
import { useCurrency } from "@/components/providers/currency";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { Card, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/number-field";
import { Modal } from "@/components/ui/modal";
import type { CatalogProduct } from "@/components/product-picker";
import { PriceImport } from "@/components/price-import";

type Form = { code: string; description: string; detail: string; supplier: string; category: string; unit: string; priceExclVat: number | null; reason: string };

export default function ProductsPage() {
  const { settings } = useSettings();
  const { fmt, currency, toDisplay } = useCurrency();
  const confirm = useConfirm();
  const toast = useToast();
  const [showArchived, setShowArchived] = useState(false);
  const { products, error, isLoading, mutate } = useProducts(true);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [editing, setEditing] = useState<CatalogProduct | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyFor, setHistoryFor] = useState<CatalogProduct | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const vatMul = 1 + settings.vatRate / 100;
  const rows = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return products.filter((p) => {
      if (!!p.archived !== showArchived) return false;
      if (cat && p.category !== cat) return false;
      const hay = `${p.code} ${p.description} ${p.detail} ${p.supplier}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [products, q, cat, showArchived]);
  const categories = useMemo(() => [...new Set([...settings.categories, ...products.map((p) => p.category)])], [settings.categories, products]);

  const openNew = () => {
    setEditing(null);
    setForm({ code: "", description: "", detail: "", supplier: "", category: settings.categories[0] ?? "General", unit: "Nos", priceExclVat: null, reason: "" });
    setFormErr(null);
  };
  const openEdit = (p: CatalogProduct) => {
    setEditing(p);
    setForm({ code: p.code, description: p.description, detail: p.detail, supplier: p.supplier, category: p.category, unit: p.unit, priceExclVat: p.priceExclVat, reason: "" });
    setFormErr(null);
  };
  const priceChanged = !!editing && !!form && form.priceExclVat !== null && round2(form.priceExclVat) !== round2(editing.priceExclVat);

  const save = async () => {
    if (!form) return;
    if (!form.code.trim() || !form.description.trim()) return setFormErr("Item code and description are required.");
    if (form.priceExclVat === null || form.priceExclVat < 0) return setFormErr("Enter a valid price.");
    if (priceChanged && form.reason.trim().length < 3) return setFormErr("Please give a reason for the price change.");
    const body = { ...form, priceExclVat: round2(form.priceExclVat) };
    const r = await confirm({
      title: editing ? `Save changes to ${editing.code}?` : `Add ${form.code.trim()} to the catalogue?`,
      message: priceChanged ? <>Price changes from <b>{fmt(editing!.priceExclVat)}</b> to <b>{fmt(body.priceExclVat)}</b>. Existing project sheets keep their current prices until updated.</> : undefined,
      confirmText: editing ? "Save changes" : "Add product",
    });
    if (!r.ok) return;
    setSaving(true);
    try {
      if (editing) await api(`/api/products/${editing.id}`, { method: "PATCH", body: { action: "update", ...body } });
      else await api("/api/products", { body });
      toast.success(editing ? "Product updated" : "Product added", body.code);
      setForm(null);
      mutate();
    } catch (e) { setFormErr(e instanceof Error ? e.message : "Failed"); } finally { setSaving(false); }
  };

  const remove = async (p: CatalogProduct) => {
    const r = await confirm({
      title: `Delete ${p.code}?`,
      message: "The product is removed from the catalogue and search. Its price history and existing projects are kept, and it can be restored later.",
      reason: "required",
      confirmText: "Delete product",
      tone: "danger",
    });
    if (!r.ok) return;
    try { await api(`/api/products/${p.id}`, { method: "DELETE", body: { reason: r.reason } }); toast.success("Product deleted", p.code); mutate(); } catch (e) { toast.error(e); }
  };

  const restore = async (p: CatalogProduct) => {
    const r = await confirm({ title: `Restore ${p.code}?`, reason: "required", confirmText: "Restore" });
    if (!r.ok) return;
    try { await api(`/api/products/${p.id}`, { method: "PATCH", body: { action: "restore", reason: r.reason } }); toast.success("Product restored", p.code); mutate(); } catch (e) { toast.error(e); }
  };

  const exportCsv = () =>
    downloadCsv(`products-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Item code", "Description", "Detail", "Supplier", "Category", "Unit", `Price excl VAT (${currency})`, `Price incl VAT (${currency})`],
      ...rows.map((p) => [p.code, p.description, p.detail, p.supplier, p.category, p.unit, toDisplay(p.priceExclVat).toFixed(2), toDisplay(p.priceExclVat * vatMul).toFixed(2)]),
    ]);

  return (
    <div>
      <PageHeader
        title="Products & prices"
        subtitle={`${products.filter((p) => !p.archived).length} active products. Prices are stored excluding VAT; incl. VAT uses the ${settings.vatRate}% rate.`}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print list</Button>
            <Button variant="outline" onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}><FileUp className="h-4 w-4" /> Import price list (PDF)</Button>
            <Button onClick={openNew}><Plus className="h-4 w-4" /> Add product</Button>
          </>
        }
      />
      <Card className="print-area">
        <div className="no-print flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, description, brand, supplier…" className="pl-9" />
          </div>
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="w-56">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Checkbox checked={showArchived} onChange={setShowArchived} label={<span className="text-sm">Show deleted</span>} />
        </div>
        {error ? <div className="p-5"><ErrorBlock error={error} onRetry={() => mutate()} /></div> : isLoading ? <LoadingBlock /> : rows.length === 0 ? (
          <EmptyState icon={<Package className="h-6 w-6" />} title={showArchived ? "No deleted products" : "No products found"} />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[1080px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">Item code</th>
                  <th className="px-3 py-3">Description</th>
                  <th className="px-3 py-3">Detail / brand</th>
                  <th className="px-3 py-3">Supplier</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3 text-right">Excl. VAT</th>
                  <th className="px-3 py-3 text-right">Incl. VAT</th>
                  <th className="px-3 py-3">Updated</th>
                  <th className="no-print px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={cn("border-b border-line last:border-0 hover:bg-surface-2", p.archived && "opacity-70")}>
                    <td className="px-5 py-2.5 font-mono text-xs font-semibold text-brand">{p.code}</td>
                    <td className="px-3 py-2.5 font-medium">{p.description}{p.unit !== "Nos" && <span className="ml-1 text-xs text-muted">/ {p.unit}</span>}</td>
                    <td className="px-3 py-2.5 text-muted">{p.detail || "—"}</td>
                    <td className="px-3 py-2.5 text-muted">{p.supplier || "—"}</td>
                    <td className="px-3 py-2.5"><Badge>{p.category}</Badge></td>
                    <td className="num px-3 py-2.5 text-right font-semibold">{fmt(p.priceExclVat)}</td>
                    <td className="num px-3 py-2.5 text-right text-muted">{fmt(round2(p.priceExclVat * vatMul))}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[11px] leading-tight text-muted" title={p.updatedAt ? `Last changed ${fmtDate(p.updatedAt, true)}` : undefined}>
                      <Updated at={p.updatedAt} created={p.createdAt} />
                    </td>
                    <td className="no-print px-5 py-2.5">
                      <div className="flex justify-end gap-1">
                        <IconBtn label="History" onClick={() => setHistoryFor(p)}><History className="h-4 w-4" /></IconBtn>
                        {p.archived ? (
                          <IconBtn label="Restore" onClick={() => restore(p)}><ArchiveRestore className="h-4 w-4" /></IconBtn>
                        ) : (
                          <>
                            <IconBtn label="Edit" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></IconBtn>
                            <IconBtn label="Delete" danger onClick={() => remove(p)}><Trash2 className="h-4 w-4" /></IconBtn>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        size="lg"
        title={editing ? `Edit ${editing.code}` : "Add product"}
        subtitle="All prices are entered excluding VAT."
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save} loading={saving}>{editing ? "Save changes" : "Add product"}</Button></>}
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            {formErr && <div className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger sm:col-span-2">{formErr}</div>}
            <Field label="Item code" required><Input value={form.code} maxLength={60} className="font-mono" onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="Category" required>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Description" required className="sm:col-span-2"><Input value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Field label="Detail / brand"><Input value={form.detail} maxLength={120} onChange={(e) => setForm({ ...form, detail: e.target.value })} /></Field>
            <Field label="Supplier"><Input value={form.supplier} maxLength={120} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></Field>
            <Field label="Unit" hint="e.g. Nos, m, roll"><Input value={form.unit} maxLength={20} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
            <Field label="Price (excl. VAT)" required hint={form.priceExclVat !== null ? `Incl. ${settings.vatRate}% VAT: ${fmt(round2(form.priceExclVat * vatMul))}` : undefined}>
              <MoneyField value={form.priceExclVat} allowEmpty onChange={(v) => setForm({ ...form, priceExclVat: v })} />
            </Field>
            {editing && (
              <Field label={priceChanged ? "Reason for price change" : "Reason for change (optional)"} required={priceChanged} className="sm:col-span-2">
                <Textarea value={form.reason} maxLength={500} rows={2} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Supplier price increase from 1 Dec" />
              </Field>
            )}
          </div>
        )}
      </Modal>

      <ProductHistoryModal product={historyFor} onClose={() => setHistoryFor(null)} />
      <PriceImport open={importOpen} onClose={() => setImportOpen(false)} products={products} onDone={() => mutate()} />
    </div>
  );
}

/** Last-changed stamp; products edited within the last 7 days are highlighted. */
function Updated({ at, created }: { at?: string; created?: string }) {
  if (!at) return <>—</>;
  const d = new Date(at);
  const edited = !created || d.getTime() - new Date(created).getTime() > 60_000;
  const recent = edited && Date.now() - d.getTime() < 7 * 24 * 3600 * 1000;
  return (
    <span className={cn(recent && "font-semibold text-brand")}>
      {d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
      <br />
      {d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

function IconBtn({ children, label, onClick, danger }: { children: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button title={label} aria-label={label} onClick={onClick} className={cn("rounded-lg p-2 text-muted transition", danger ? "hover:bg-danger-soft hover:text-danger" : "hover:bg-surface-2 hover:text-fg")}>
      {children}
    </button>
  );
}

type HistoryRow = { id: string; action: string; oldPrice: number | null; newPrice: number | null; changes: Record<string, { from: unknown; to: unknown }> | null; reason: string | null; createdAt: string; changedBy: { fullName: string } | null };


function ProductHistoryModal({ product, onClose }: { product: CatalogProduct | null; onClose: () => void }) {
  const { fmt } = useCurrency();
  const { data } = useSWR<{ history: HistoryRow[] }>(product ? `/api/products/${product.id}/history` : null, fetcher);
  return (
    <Modal open={!!product} onClose={onClose} size="lg" title={`History · ${product?.code ?? ""}`} subtitle={product?.description}>
      {!data ? <LoadingBlock /> : data.history.length === 0 ? <div className="py-8 text-center text-sm text-muted">No history yet.</div> : (
        <ol className="relative space-y-5 border-l border-line pl-6">
          {data.history.map((h) => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[29px] top-1 h-3 w-3 rounded-full border-2 border-surface bg-brand" />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge tone={ACTION_TONE[h.action]}>{ACTION_LABEL[h.action] ?? h.action}</Badge>
                <span className="text-muted">{fmtDate(h.createdAt, true)} · {h.changedBy?.fullName ?? "System"}</span>
              </div>
              {h.oldPrice !== null && h.newPrice !== null && h.oldPrice !== h.newPrice && (
                <div className="num mt-1.5 text-sm">Price {fmt(h.oldPrice)} → <b>{fmt(h.newPrice)}</b> <span className={h.newPrice > h.oldPrice ? "text-danger" : "text-success"}>({h.newPrice > h.oldPrice ? "+" : ""}{(((h.newPrice - h.oldPrice) / (h.oldPrice || 1)) * 100).toFixed(1)}%)</span></div>
              )}
              {h.action === "CREATED" && h.newPrice !== null && <div className="num mt-1.5 text-sm">Price {fmt(h.newPrice)}</div>}
              {h.changes && Object.entries(h.changes).filter(([k]) => k !== "priceExclVat").map(([k, v]) => (
                <div key={k} className="mt-1 text-xs text-muted">{k}: “{String(v.from || "—")}” → “{String(v.to || "—")}”</div>
              ))}
              {h.reason && <div className="mt-1 text-xs italic text-muted">Reason: {h.reason}</div>}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
