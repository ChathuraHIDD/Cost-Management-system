"use client";
import { useEffect, useState } from "react";
import { Building2, Coins, Percent, Plus, Receipt, Save, ShieldCheck, Tags, Trash2, Undo2 } from "lucide-react";
import { api } from "@/lib/client/api";
import { settingsSchema, type AppSettings } from "@/lib/settings-shared";
import { useSettings } from "@/components/providers/settings";
import { useCurrency } from "@/components/providers/currency";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { useDirtyGuard } from "@/components/providers/dirty";
import { Card, CardHeader, LoadingBlock, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Switch } from "@/components/ui/input";
import { MoneyField, NumberField } from "@/components/ui/number-field";
import { ResetDataCard } from "@/components/reset-data-card";

export default function SettingsPage() {
  const { settings, loaded, mutate } = useSettings();
  const { rateInfo } = useCurrency();
  const confirm = useConfirm();
  const toast = useToast();
  const [s, setS] = useState<AppSettings | null>(null);
  const [newCat, setNewCat] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (loaded && !s) setS(structuredClone(settings)); }, [loaded, settings, s]);
  const dirty = !!s && JSON.stringify(s) !== JSON.stringify(settings);
  useDirtyGuard("settings", dirty);
  if (!s) return <LoadingBlock />;

  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setS({ ...s, [k]: v });

  const save = async () => {
    const parsed = settingsSchema.safeParse(s);
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      return toast.error(`${i.message} (${i.path.join(".")})`, "Check the settings");
    }
    if (!s.marginOptions.length) return toast.error("Add at least one margin option.");
    const r = await confirm({
      title: "Save system settings?",
      message: "Changes apply to new projects and to everyone using the system. Existing projects keep their own VAT rate and charges.",
      confirmText: "Save settings",
    });
    if (!r.ok) return;
    setBusy(true);
    try {
      const res = await api<{ settings: AppSettings }>("/api/settings", { method: "PUT", body: parsed.data });
      await mutate(res, { revalidate: false });
      setS(structuredClone(res.settings));
      toast.success("Settings saved");
    } catch (e) { toast.error(e, "Could not save"); } finally { setBusy(false); }
  };

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="System settings"
        subtitle="Company details, tax, pricing defaults, currency and approval settings."
        actions={
          <>
            {dirty && <Button variant="ghost" onClick={() => setS(structuredClone(settings))}><Undo2 className="h-4 w-4" /> Discard</Button>}
            <Button onClick={save} loading={busy} disabled={!dirty}><Save className="h-4 w-4" /> Save settings</Button>
          </>
        }
      />
      <div className="space-y-6">
        <Card>
          <CardHeader icon={<Building2 className="h-4 w-4" />} title="Company" subtitle="Printed on every report" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            {([["name", "Company name"], ["tagline", "Tagline"], ["phone", "Phone"], ["email", "Email"], ["website", "Website"], ["vatNo", "VAT registration no."]] as const).map(([k, l]) => (
              <Field key={k} label={l} required={k === "name"}><Input value={s.company[k]} maxLength={120} onChange={(e) => set("company", { ...s.company, [k]: e.target.value })} /></Field>
            ))}
            <Field label="Address" className="sm:col-span-2"><Input value={s.company.address} maxLength={300} onChange={(e) => set("company", { ...s.company, address: e.target.value })} /></Field>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Percent className="h-4 w-4" />} title="Tax & margins" />
          <div className="grid gap-4 p-5 sm:grid-cols-3">
            <Field label="VAT rate" hint="Used for new projects"><NumberField value={s.vatRate} min={0} max={100} decimals={2} suffix="%" onChange={(v) => set("vatRate", v ?? 0)} /></Field>
            <Field label="Default margin" hint="Pre-selected on new projects"><NumberField value={s.defaultMargin} min={0} max={95} decimals={2} suffix="%" onChange={(v) => set("defaultMargin", v ?? 0)} /></Field>
            <Field label="Margin options" hint="Shown in every calculator (max 8)">
              <div className="flex flex-wrap gap-2">
                {s.marginOptions.map((m, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <NumberField value={m} min={0} max={95} decimals={2} suffix="%" className="w-24" onChange={(v) => set("marginOptions", s.marginOptions.map((x, j) => (j === i ? v ?? 0 : x)))} />
                    {s.marginOptions.length > 1 && <button className="rounded p-1 text-muted hover:text-danger" onClick={() => set("marginOptions", s.marginOptions.filter((_, j) => j !== i))} aria-label="Remove margin"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                ))}
                {s.marginOptions.length < 8 && <Button size="sm" variant="outline" onClick={() => set("marginOptions", [...s.marginOptions, 35])}><Plus className="h-3.5 w-3.5" /></Button>}
              </div>
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={<Receipt className="h-4 w-4" />}
            title="Default additional charges"
            subtitle="Added to every new project (editable per project)"
            actions={<Button size="sm" variant="outline" onClick={() => set("defaultCharges", [...s.defaultCharges, { code: "", label: "", amount: 0 }])}><Plus className="h-4 w-4" /> Add</Button>}
          />
          <div className="divide-y divide-line">
            {s.defaultCharges.map((c, i) => (
              <div key={i} className="grid grid-cols-[120px_1fr_180px_auto] items-center gap-3 px-5 py-2.5">
                <Input value={c.code} maxLength={30} placeholder="Code" className="h-9 font-mono text-xs" onChange={(e) => set("defaultCharges", s.defaultCharges.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} />
                <Input value={c.label} maxLength={80} placeholder="Name" className="h-9" onChange={(e) => set("defaultCharges", s.defaultCharges.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <MoneyField value={c.amount} className="[&_input]:h-9" onChange={(v) => set("defaultCharges", s.defaultCharges.map((x, j) => (j === i ? { ...x, amount: v ?? 0 } : x)))} />
                <button className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger" onClick={() => set("defaultCharges", s.defaultCharges.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader icon={<Coins className="h-4 w-4" />} title="Currency" subtitle="LKR ↔ USD conversion" />
            <div className="grid gap-4 p-5">
              <Field label="Exchange rate source">
                <Select value={s.currency.mode} onChange={(e) => set("currency", { ...s.currency, mode: e.target.value as "auto" | "manual" })}>
                  <option value="auto">Live market rate (falls back to manual)</option>
                  <option value="manual">Manual rate only</option>
                </Select>
              </Field>
              <Field label="Manual rate (LKR per 1 USD)" hint={rateInfo ? `Currently in use: Rs ${rateInfo.rate.toFixed(2)} (${rateInfo.source})` : undefined}>
                <NumberField value={s.currency.manualRate} min={0.01} max={1000000} decimals={4} prefix="Rs" onChange={(v) => set("currency", { ...s.currency, manualRate: v ?? 1 })} />
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader icon={<ShieldCheck className="h-4 w-4" />} title="Approval & access" />
            <div className="grid gap-4 p-5">
              <Field label="Default approver name"><Input value={s.approval.signatoryName} maxLength={80} onChange={(e) => set("approval", { ...s.approval, signatoryName: e.target.value })} /></Field>
              <Field label="Approver title"><Input value={s.approval.signatoryTitle} maxLength={80} onChange={(e) => set("approval", { ...s.approval, signatoryTitle: e.target.value })} /></Field>
              <Switch checked={s.allowRegistration} onChange={(v) => set("allowRegistration", v)} label={<span className="text-sm">Allow engineers to register their own accounts</span>} />
            </div>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Payback defaults" subtitle="Pre-filled on new projects" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Rate per unit"><NumberField value={s.payback.rate} min={0} max={1000000} decimals={2} prefix="Rs" onChange={(v) => set("payback", { ...s.payback, rate: v ?? 0 })} /></Field>
              <Field label="Factor (units / kW / month)"><NumberField value={s.payback.factor} min={0} max={10000} decimals={2} onChange={(v) => set("payback", { ...s.payback, factor: v ?? 0 })} /></Field>
            </div>
          </Card>
          <Card>
            <CardHeader icon={<Tags className="h-4 w-4" />} title="Product categories" />
            <div className="p-5">
              <div className="flex flex-wrap gap-2">
                {s.categories.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-1 pl-3 pr-1.5 text-xs font-medium">
                    {c}
                    {s.categories.length > 1 && <button onClick={() => set("categories", s.categories.filter((x) => x !== c))} className="rounded-full p-0.5 text-muted hover:text-danger" aria-label={`Remove ${c}`}><Trash2 className="h-3 w-3" /></button>}
                  </span>
                ))}
              </div>
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = newCat.trim(); if (v && !s.categories.includes(v)) set("categories", [...s.categories, v]); setNewCat(""); }}>
                <Input value={newCat} maxLength={60} onChange={(e) => setNewCat(e.target.value)} placeholder="New category" className="h-9" />
                <Button type="submit" size="sm" variant="outline" className="h-9"><Plus className="h-4 w-4" /> Add</Button>
              </form>
            </div>
          </Card>
        </div>

        <ResetDataCard />
      </div>
    </div>
  );
}
