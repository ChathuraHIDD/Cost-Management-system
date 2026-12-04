"use client";
import { useMemo, useState } from "react";
import { FileUp, ShieldCheck } from "lucide-react";
import { ApiError, api } from "@/lib/client/api";
import { cn } from "@/lib/format";
import { round2 } from "@/lib/calc";
import { normCode } from "@/lib/default-kits";
import { useSettings } from "@/components/providers/settings";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Switch, Textarea } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import type { CatalogProduct } from "@/components/product-picker";

type ParsedRow = { line: number; text: string; code: string; description: string; price: number | null; productId: string | null; match: "code" | "suggested" | null; vatPair: boolean };
type Parsed = { fileName: string; pages: number; lines: number; rows: ParsedRow[] };
type Action = "update" | "new" | "skip";
type Row = ParsedRow & { key: number; action: Action; target: string; pdfPrice: number; newCode: string; newDesc: string; category: string };

const fmtRs = (n: number) => `Rs ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Upload a supplier price list PDF, review every change, then apply. The PDF itself is never stored. */
export function PriceImport({ open, onClose, products, onDone }: { open: boolean; onClose: () => void; products: CatalogProduct[]; onDone: () => void }) {
  const { settings } = useSettings();
  const confirm = useConfirm();
  const toast = useToast();
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [inclVat, setInclVat] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [reason, setReason] = useState("");
  const [showAll, setShowAll] = useState(false);

  const active = useMemo(() => products.filter((p) => !p.archived), [products]);
  const byId = useMemo(() => new Map(active.map((p) => [p.id, p])), [active]);
  const byCode = useMemo(() => new Map(active.map((p) => [normCode(p.code), p])), [active]);
  const vatMul = 1 + settings.vatRate / 100;
  const excl = (r: Row) => round2(inclVat ? r.pdfPrice / vatMul : r.pdfPrice);
  const targetOf = (r: Row) => byCode.get(normCode(r.target));

  const reset = () => { setParsed(null); setRows([]); setErr(null); setReason(""); setSupplier(""); setInclVat(false); setShowAll(false); };
  const close = () => { reset(); onClose(); };

  const upload = async (f: File) => {
    setErr(null);
    if (f.type && f.type !== "application/pdf") return setErr("Please choose a PDF file.");
    if (f.size > 4 * 1024 * 1024) return setErr("The PDF is larger than 4 MB.");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch("/api/products/import", { method: "POST", body: fd, credentials: "same-origin" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || "The PDF could not be read.");
      const p = data as Parsed;
      setParsed(p);
      setRows(
        p.rows.map((r, i) => {
          const prod = r.productId ? byId.get(r.productId) : undefined;
          const changed = !!prod && r.price !== null && Math.abs(prod.priceExclVat - r.price) >= 0.005;
          return {
            ...r,
            key: i,
            pdfPrice: r.price ?? 0,
            target: prod?.code ?? "",
            action: prod && r.match === "code" && changed ? "update" : "skip",
            newCode: r.code,
            newDesc: r.description,
            category: settings.categories.includes("General") ? "General" : settings.categories[0] ?? "General",
          };
        }),
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "The PDF could not be read.");
    } finally {
      setBusy(false);
    }
  };

  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const updates = rows.filter((r) => r.action === "update" && targetOf(r));
  const creates = rows.filter((r) => r.action === "new");
  const changedCount = updates.filter((r) => Math.abs(targetOf(r)!.priceExclVat - excl(r)) >= 0.005).length;
  const dupTargets = (() => {
    const seen = new Map<string, number>();
    for (const r of updates) seen.set(targetOf(r)!.id, (seen.get(targetOf(r)!.id) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([id]) => id));
  })();
  const matchedSame = rows.filter((r) => r.action === "skip" && r.match === "code" && r.productId && Math.abs((byId.get(r.productId)?.priceExclVat ?? -1) - excl(r)) < 0.005).length;
  const visible = showAll ? rows : rows.filter((r) => r.action !== "skip" || (r.match !== "code" || !r.productId) || Math.abs((byId.get(r.productId)?.priceExclVat ?? -1) - excl(r)) >= 0.005);

  const apply = async () => {
    setErr(null);
    if (reason.trim().length < 3) return setErr("Give a reason, e.g. “Sierra price list, 1 Dec 2026”.");
    if (dupTargets.size) return setErr("The same product is selected on more than one line. Keep one line per product.");
    for (const r of creates) {
      if (!r.newCode.trim() || !r.newDesc.trim()) return setErr(`Line ${r.line}: a new product needs an item code and description.`);
      if (byCode.has(normCode(r.newCode))) return setErr(`Line ${r.line}: item code ${r.newCode} already exists — choose “Update” instead.`);
    }
    const n = changedCount + creates.length;
    if (!n) return setErr("Nothing to change: tick at least one price update or new product.");
    const c = await confirm({
      title: `Apply ${n} change${n === 1 ? "" : "s"} to the product list?`,
      message: <>{changedCount} price{changedCount === 1 ? "" : "s"} will be updated and {creates.length} new product{creates.length === 1 ? "" : "s"} added. Every change is recorded in product history. Existing project sheets keep their prices until updated.</>,
      confirmText: "Apply changes",
    });
    if (!c.ok) return;
    setBusy(true);
    try {
      const res = await api<{ updated: number; created: number }>("/api/products/import/apply", {
        body: {
          fileName: parsed?.fileName ?? "",
          reason,
          updates: updates.map((r) => ({ id: targetOf(r)!.id, priceExclVat: excl(r) })),
          creates: creates.map((r) => ({
            code: r.newCode.trim(), description: r.newDesc.trim(), detail: "", supplier: supplier.trim(), category: r.category, unit: "Nos", priceExclVat: excl(r),
          })),
        },
      });
      toast.success("Product list updated", `${res.updated} price${res.updated === 1 ? "" : "s"} changed · ${res.created} product${res.created === 1 ? "" : "s"} added. The PDF was discarded.`);
      onDone();
      close();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not apply the changes.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      dismissable={!busy}
      title="Import supplier price list"
      subtitle={parsed ? `${parsed.fileName} · ${parsed.pages} page${parsed.pages === 1 ? "" : "s"} · ${parsed.rows.length} priced lines found` : "Upload the supplier's PDF. You review every change before anything is updated."}
      footer={parsed ? (
        <>
          <Button variant="ghost" onClick={reset} disabled={busy}>Choose another PDF</Button>
          <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
          <Button onClick={apply} loading={busy} disabled={!changedCount && !creates.length}>Approve &amp; update ({changedCount + creates.length})</Button>
        </>
      ) : undefined}
    >
      {err && <div className="mb-4 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{err}</div>}

      {!parsed ? (
        <div>
          <label
            className={cn("flex h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong text-sm text-muted hover:border-brand", busy && "pointer-events-none opacity-60")}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) upload(f); }}
          >
            <FileUp className="h-7 w-7" />
            <span className="font-medium text-fg">{busy ? "Reading the PDF…" : "Drop the PDF here or click to choose"}</span>
            <span className="text-xs">Digital PDF up to 4 MB · lines are matched to products by item code</span>
            <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
          </label>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted"><ShieldCheck className="h-4 w-4" /> The PDF is read in memory and discarded straight away. It is never saved.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm">
            <span><b>{changedCount}</b> price changes</span>
            <span><b>{creates.length}</b> new products</span>
            <span className="text-muted">{matchedSame} already up to date</span>
            <span className="text-muted">{rows.filter((r) => !r.productId && r.action === "skip").length} not matched</span>
            <div className="ml-auto flex flex-wrap items-center gap-4">
              <Switch checked={inclVat} onChange={setInclVat} label={<span className="text-sm">PDF prices include {settings.vatRate}% VAT</span>} />
              <Checkbox checked={showAll} onChange={setShowAll} label={<span className="text-sm">Show unchanged</span>} />
            </div>
          </div>

          <datalist id="import-codes">
            {active.map((p) => <option key={p.id} value={p.code}>{p.description}</option>)}
          </datalist>

          <div className="scroll-thin max-h-[48vh] overflow-auto rounded-xl border border-line">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-3 py-2">From the PDF</th>
                  <th className="w-32 px-2 py-2">Action</th>
                  <th className="px-2 py-2">Product</th>
                  <th className="w-28 px-2 py-2 text-right">Current</th>
                  <th className="w-36 px-2 py-2 text-right">New (excl. VAT)</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const t = targetOf(r);
                  const newPrice = excl(r);
                  const diff = t ? newPrice - t.priceExclVat : 0;
                  return (
                    <tr key={r.key} className={cn("border-b border-line align-top last:border-0", r.action === "skip" && "opacity-60", t && dupTargets.has(t.id) && r.action === "update" && "bg-danger-soft")}>
                      <td className="max-w-[260px] px-3 py-2">
                        <div className="truncate font-medium" title={r.text}>{r.code && <span className="mr-1.5 font-mono text-[11px] font-semibold text-brand">{r.code}</span>}{r.description}</div>
                        <div className="text-[11px] text-muted">Line {r.line} · {fmtRs(r.pdfPrice)}{r.match === "suggested" && <span className="ml-1 font-semibold text-warning">· suggested match, please check</span>}</div>
                      </td>
                      <td className="px-2 py-2">
                        <Select value={r.action} className="h-8 text-xs" onChange={(e) => set(r.key, { action: e.target.value as Action })}>
                          <option value="update">Update price</option>
                          <option value="new">Add as new</option>
                          <option value="skip">Ignore</option>
                        </Select>
                      </td>
                      <td className="px-2 py-2">
                        {r.action === "new" ? (
                          <div className="grid gap-1.5 sm:grid-cols-[110px_1fr]">
                            <Input value={r.newCode} maxLength={60} placeholder="Item code" className="h-8 font-mono text-xs" onChange={(e) => set(r.key, { newCode: e.target.value })} />
                            <Input value={r.newDesc} maxLength={200} placeholder="Description" className="h-8 text-xs" onChange={(e) => set(r.key, { newDesc: e.target.value })} />
                            <Select value={r.category} className="h-8 text-xs sm:col-span-2" onChange={(e) => set(r.key, { category: e.target.value })}>
                              {settings.categories.map((c) => <option key={c}>{c}</option>)}
                            </Select>
                          </div>
                        ) : (
                          <div>
                            <Input list="import-codes" value={r.target} placeholder="Item code…" className={cn("h-8 font-mono text-xs", r.action === "update" && !t && "border-danger")} onChange={(e) => set(r.key, { target: e.target.value, ...(byCode.get(normCode(e.target.value)) && r.action === "skip" ? { action: "update" as Action } : {}) })} />
                            <div className="mt-0.5 truncate text-[11px] text-muted">{t ? t.description : r.action === "update" ? <span className="text-danger">Choose an existing item code</span> : "—"}</div>
                          </div>
                        )}
                      </td>
                      <td className="num px-2 py-2 text-right text-muted">{t && r.action !== "new" ? fmtRs(t.priceExclVat) : "—"}</td>
                      <td className="px-2 py-2">
                        <NumberField value={r.pdfPrice} min={0} max={1e11} decimals={2} prefix="Rs" className="[&_input]:h-8" onChange={(v) => set(r.key, { pdfPrice: v ?? 0 })} />
                        <div className="num mt-0.5 text-right text-[11px]">
                          {inclVat && <span className="text-muted">excl. {fmtRs(newPrice)} </span>}
                          {t && r.action === "update" && Math.abs(diff) >= 0.005 && (
                            <span className={diff > 0 ? "text-danger" : "text-success"}>{diff > 0 ? "+" : ""}{((diff / (t.priceExclVat || 1)) * 100).toFixed(1)}%</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {visible.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-muted">All matched prices are already up to date. Tick “Show unchanged” to see every line.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reason" required hint="Saved in product history for every change">
              <Textarea value={reason} rows={2} maxLength={500} placeholder="e.g. Sierra price list, 1 Dec 2026" onChange={(e) => setReason(e.target.value)} />
            </Field>
            <Field label="Supplier for new products" hint="Optional">
              <Input value={supplier} maxLength={120} onChange={(e) => setSupplier(e.target.value)} />
            </Field>
          </div>
        </div>
      )}
    </Modal>
  );
}
