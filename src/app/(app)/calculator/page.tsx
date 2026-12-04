"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowRight, Calculator, CheckCircle2 } from "lucide-react";
import { api, fetcher } from "@/lib/client/api";
import { cn } from "@/lib/format";
import { marginOption, type Sheet } from "@/lib/calc";
import { useSession } from "@/components/providers/session";
import { useSettings } from "@/components/providers/settings";
import { useCurrency } from "@/components/providers/currency";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Select, Switch } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/number-field";
import { MarginOptions } from "@/components/margin-options";

type ProjectRow = { id: string; refNo: string; status: string; customerName: string; totalCost: number; marginPct: number };

export default function CalculatorPage() {
  const user = useSession();
  const { settings } = useSettings();
  const { fmt } = useCurrency();
  const confirm = useConfirm();
  const toast = useToast();
  const canApply = user.role !== "FINANCE";
  const { data } = useSWR<{ projects: ProjectRow[] }>(canApply ? "/api/projects" : null, fetcher);
  const editable = (data?.projects ?? []).filter((p) => p.status === "DRAFT" || p.status === "DECLINED");

  const [cost, setCost] = useState<number | null>(930000);
  const [margin, setMargin] = useState<number>(settings.defaultMargin);
  const [withVat, setWithVat] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState(false);

  const opt = useMemo(() => marginOption(cost ?? 0, margin), [cost, margin]);
  const vat = withVat ? (opt.sellingPrice * settings.vatRate) / 100 : 0;
  const allMargins = [...settings.marginOptions, ...(settings.marginOptions.includes(margin) ? [] : [margin])];

  const loadProject = (id: string) => {
    setProjectId(id);
    const p = editable.find((x) => x.id === id);
    if (p) { setCost(p.totalCost); setMargin(p.marginPct); }
  };

  const apply = async () => {
    const p = editable.find((x) => x.id === projectId);
    if (!p) return;
    const r = await confirm({ title: `Use ${margin}% margin for ${p.refNo}?`, message: `The project's margin will change from ${p.marginPct}% to ${margin}%. Its project summary and final price are recalculated.` });
    if (!r.ok) return;
    setBusy(true);
    try {
      const res = await api<{ sheet: Sheet; project: { updatedAt: string } }>(`/api/projects/${p.id}`);
      await api(`/api/projects/${p.id}`, { method: "PUT", body: { sheet: { ...res.sheet, marginPct: margin }, expectedUpdatedAt: res.project.updatedAt } });
      toast.success("Margin applied", `${p.refNo} now uses a ${margin}% margin.`);
    } catch (e) { toast.error(e, "Could not apply margin"); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Final cost calculator" subtitle="Enter a project cost and compare selling prices at different gross-profit margins." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader icon={<Calculator className="h-4 w-4" />} title="Project cost" subtitle="Selling price = cost ÷ (1 − margin)" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Project cost" hint="Total cost including materials and charges">
                <MoneyField value={cost} allowEmpty onChange={setCost} className="[&_input]:h-12 [&_input]:text-lg [&_input]:font-semibold" />
              </Field>
              {canApply && (
                <Field label="Load cost from a project (optional)" hint="Draft or declined projects">
                  <Select value={projectId} onChange={(e) => loadProject(e.target.value)} className="h-12">
                    <option value="">— Select a project —</option>
                    {editable.map((p) => <option key={p.id} value={p.id}>{p.refNo} · {p.customerName}</option>)}
                  </Select>
                </Field>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Margin options" subtitle="Select one to see its full breakdown" />
            <div className="p-5">
              <MarginOptions cost={cost ?? 0} value={margin} onChange={setMargin} options={settings.marginOptions} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Comparison" />
            <div className="scroll-thin overflow-x-auto">
              <table className="num w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <th className="px-5 py-3 text-left">GP margin</th>
                    <th className="px-3 py-3 text-right">Sales price</th>
                    <th className="px-3 py-3 text-right">Profit</th>
                    <th className="px-3 py-3 text-right">Markup</th>
                    <th className="px-5 py-3 text-right">Incl. {settings.vatRate}% VAT</th>
                  </tr>
                </thead>
                <tbody>
                  {allMargins.map((m) => {
                    const o = marginOption(cost ?? 0, m);
                    return (
                      <tr key={m} onClick={() => setMargin(m)} className={cn("cursor-pointer border-b border-line last:border-0", m === margin ? "bg-brand-soft" : "hover:bg-surface-2")}>
                        <td className="px-5 py-3 font-semibold">{m}% {m === margin && <CheckCircle2 className="ml-1 inline h-4 w-4 text-brand" />}</td>
                        <td className="px-3 py-3 text-right font-semibold">{fmt(o.sellingPrice)}</td>
                        <td className="px-3 py-3 text-right text-success">{fmt(o.profit)}</td>
                        <td className="px-3 py-3 text-right">{o.markupPct.toFixed(2)}%</td>
                        <td className="px-5 py-3 text-right">{fmt(o.sellingPrice * (1 + settings.vatRate / 100))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        <aside className="space-y-6 xl:sticky xl:top-20 xl:self-start">
          <Card>
            <CardHeader title="Selected margin" subtitle={`${margin}% gross profit`} />
            <dl className="num divide-y divide-line text-sm">
              <div className="flex justify-between px-5 py-3"><dt className="text-muted">Project cost</dt><dd className="font-medium">{fmt(cost ?? 0)}</dd></div>
              <div className="flex justify-between px-5 py-3"><dt className="text-muted">Profit</dt><dd className="font-medium text-success">{fmt(opt.profit)}</dd></div>
              <div className="flex justify-between bg-surface-2 px-5 py-3"><dt className="font-medium">Sales price</dt><dd className="font-semibold">{fmt(opt.sellingPrice)}</dd></div>
              <div className="px-5 py-3"><Switch checked={withVat} onChange={setWithVat} label={<span className="text-sm">Add {settings.vatRate}% VAT</span>} /></div>
              {withVat && <div className="flex justify-between px-5 py-3"><dt className="text-muted">VAT</dt><dd className="font-medium">{fmt(vat)}</dd></div>}
            </dl>
            <div className="brand-gradient rounded-b-xl px-5 py-4 text-white">
              <div className="text-xs font-medium uppercase tracking-wider opacity-90">Final price</div>
              <div className="num mt-1 text-2xl font-bold">{fmt(opt.sellingPrice + vat)}</div>
            </div>
          </Card>
          {canApply && (
            <Card className="p-5">
              <div className="text-sm font-semibold">Use as my margin</div>
              <p className="mt-1 text-xs text-muted">Apply the selected margin to a draft project. It is added to that project&apos;s summary.</p>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="mt-3">
                <option value="">— Select a project —</option>
                {editable.map((p) => <option key={p.id} value={p.id}>{p.refNo} · {p.customerName}</option>)}
              </Select>
              <Button className="mt-3 w-full" onClick={apply} loading={busy} disabled={!projectId}>Apply {margin}% margin <ArrowRight className="h-4 w-4" /></Button>
              {projectId && <Link href={`/projects/${projectId}`} className="mt-2 block text-center text-xs font-semibold text-brand hover:underline">Open project</Link>}
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
