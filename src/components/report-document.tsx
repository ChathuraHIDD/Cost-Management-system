"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { cn, fmtDate, fmtQty } from "@/lib/format";
import { computeTotals, lineAmount, lineVat, type Sheet } from "@/lib/calc";
import type { AppSettings } from "@/lib/settings-shared";
import { useCurrency } from "@/components/providers/currency";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/input";

export type ReportMeta = {
  refNo: string;
  status: string;
  revision?: number | null;
  preparedBy: string;
  preparedAt?: string | null;
  /** Engineer's signature captured when the project was sent for approval. */
  preparedSignature?: string | null;
  approval?: {
    signatoryName: string | null;
    signatoryTitle: string | null;
    signatureData: string | null;
    decidedAt: string | null;
    remarks?: string;
  } | null;
};

export function ReportView({ sheet, meta, settings }: { sheet: Sheet; meta: ReportMeta; settings: AppSettings }) {
  const router = useRouter();
  const [internal, setInternal] = useState(true);
  const [showSupplier, setShowSupplier] = useState(false);
  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => router.back()}><ArrowLeft className="h-4 w-4" /> Back</Button>
        <div className="flex flex-wrap items-center gap-5">
          <Switch checked={internal} onChange={setInternal} label={<span className="text-sm">Internal costing</span>} />
          <Switch checked={showSupplier} onChange={setShowSupplier} label={<span className="text-sm">Supplier column</span>} />
          <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print / Save PDF</Button>
        </div>
      </div>
      <ReportDocument sheet={sheet} meta={meta} settings={settings} internal={internal} showSupplier={showSupplier} />
    </div>
  );
}

export function ReportDocument({ sheet, meta, settings, internal = true, showSupplier = false }: { sheet: Sheet; meta: ReportMeta; settings: AppSettings; internal?: boolean; showSupplier?: boolean }) {
  const { fmt, currency, rate } = useCurrency();
  const t = computeTotals(sheet);
  const c = sheet.customer;
  const co = settings.company;
  const approved = meta.status === "APPROVED" && meta.approval;
  const money = (n: number | null) => fmt(n, { plain: true });

  return (
    <article className="print-area relative mx-auto max-w-[900px] overflow-hidden rounded-xl border border-line bg-white p-10 text-[12.5px] leading-relaxed text-[#16161a] shadow-card">
      {!approved && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="-rotate-[28deg] select-none whitespace-nowrap text-[90px] font-black tracking-widest text-black/[0.04]">
            {meta.status === "PENDING" ? "PENDING APPROVAL" : meta.status === "DECLINED" ? "DECLINED" : "DRAFT"}
          </span>
        </div>
      )}

      {/* Header */}
      <header className="relative flex items-start justify-between gap-8 border-b-2 border-[#16161a] pb-5">
        <div>
          <img src="/brand/logo-light.png" alt="BatteryLab" className="h-14 w-auto" />
          <div className="mt-3 space-y-0.5 text-[11px] text-[#55555f]">
            {co.address && <div>{co.address}</div>}
            <div>{[co.phone, co.email, co.website].filter(Boolean).join("  ·  ")}</div>
            {co.vatNo && <div>VAT Reg. No: {co.vatNo}</div>}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e8682b]">{internal ? "Project Cost Summary" : "Project Quotation"}</div>
          <div className="mt-1 text-2xl font-bold tracking-tight">{meta.refNo}</div>
          <table className="ml-auto mt-2 text-[11px]">
            <tbody>
              <tr><td className="pr-3 text-[#6b6b78]">Date</td><td className="font-medium">{fmtDate(meta.approval?.decidedAt ?? meta.preparedAt ?? new Date())}</td></tr>
              {meta.revision ? <tr><td className="pr-3 text-[#6b6b78]">Revision</td><td className="font-medium">{meta.revision}</td></tr> : null}
              <tr><td className="pr-3 text-[#6b6b78]">Status</td><td className={cn("font-semibold", approved ? "text-[#15803d]" : "text-[#b45309]")}>{approved ? "APPROVED" : meta.status === "PENDING" ? "PENDING APPROVAL" : meta.status}</td></tr>
              <tr><td className="pr-3 text-[#6b6b78]">Currency</td><td className="font-medium">{currency}{currency === "USD" ? ` (1 USD = Rs ${rate.toFixed(2)})` : ""}</td></tr>
            </tbody>
          </table>
        </div>
      </header>

      {/* Customer */}
      <section className="relative mt-6 grid grid-cols-2 gap-6 avoid-break">
        <InfoBlock title="Customer" rows={[["Name", c.customerName], ["Address", c.address], ["Mobile", c.mobile]]} />
        <InfoBlock
          title="System"
          rows={[
            ["Inverter", c.inverter],
            ["System size", c.systemSize || (c.systemSizeKw ? `${c.systemSizeKw} kW` : "")],
            ["Panels", [c.noOfPanels ? `${c.noOfPanels} ×` : "", c.panelSize].filter(Boolean).join(" ")],
            ["Monthly bill", c.monthlyBill !== null ? fmt(c.monthlyBill) : ""],
          ]}
        />
      </section>

      {/* Items */}
      <section className="relative mt-7">
        <SectionTitle>Bill of materials</SectionTitle>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#16161a] text-left text-[10px] font-semibold uppercase tracking-wider text-white">
              <th className="w-8 px-2 py-2">#</th>
              <th className="px-2 py-2">Code</th>
              <th className="px-2 py-2">Description</th>
              {showSupplier && <th className="px-2 py-2">Supplier</th>}
              <th className="px-2 py-2 text-right">Qty</th>
              {internal && <th className="px-2 py-2 text-right">Unit price</th>}
              {internal && <th className="px-2 py-2 text-center">VAT</th>}
              {internal && <th className="px-2 py-2 text-right">Amount</th>}
            </tr>
          </thead>
          <tbody>
            {sheet.items.map((i, idx) => (
              <tr key={i.key} className="border-b border-[#e4e4ea] align-top even:bg-[#fafafb]">
                <td className="num px-2 py-1.5 text-[#6b6b78]">{idx + 1}</td>
                <td className="px-2 py-1.5 font-mono text-[10.5px]">{i.code}</td>
                <td className="px-2 py-1.5">{i.description}{i.detail && <span className="text-[#6b6b78]"> · {i.detail}</span>}</td>
                {showSupplier && <td className="px-2 py-1.5 text-[#55555f]">{i.supplier || "—"}</td>}
                <td className="num whitespace-nowrap px-2 py-1.5 text-right">{fmtQty(i.qty)}{i.unit !== "Nos" ? ` ${i.unit}` : ""}</td>
                {internal && <td className="num whitespace-nowrap px-2 py-1.5 text-right">{money(i.unitPrice)}</td>}
                {internal && <td className="px-2 py-1.5 text-center text-[10.5px]">{i.vat ? `${sheet.vatRate}%` : "—"}</td>}
                {internal && <td className="num whitespace-nowrap px-2 py-1.5 text-right font-medium">{money(lineAmount(i) + lineVat(i, sheet.vatRate))}</td>}
              </tr>
            ))}
            {sheet.items.length === 0 && <tr><td colSpan={8} className="px-2 py-4 text-center text-[#6b6b78]">No items</td></tr>}
          </tbody>
        </table>
      </section>

      {/* Charges + Summary */}
      <section className={cn("relative mt-7 grid gap-8 avoid-break", internal ? "grid-cols-[1fr_330px]" : "grid-cols-[1fr_300px]")}>
        <div>
          {internal && (
            <>
              <SectionTitle>Additional charges</SectionTitle>
              <table className="w-full border-collapse">
                <tbody>
                  {sheet.charges.map((ch) => (
                    <tr key={ch.key} className="border-b border-[#e4e4ea]">
                      <td className="py-1.5 pr-2 font-mono text-[10.5px] text-[#6b6b78]">{ch.code}</td>
                      <td className="py-1.5 pr-2">{ch.label}</td>
                      <td className="num py-1.5 text-right">{money(ch.amount)}</td>
                    </tr>
                  ))}
                  {sheet.charges.length === 0 && <tr><td className="py-2 text-[#6b6b78]">None</td></tr>}
                </tbody>
              </table>
            </>
          )}
          {t.paybackYears !== null && (
            <div className="mt-5 rounded-lg border border-[#e4e4ea] p-3.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6b6b78]">Estimated payback</div>
              <div className="mt-1.5 grid grid-cols-3 gap-3 text-[11.5px]">
                <div><div className="text-[#6b6b78]">Monthly units</div><div className="num font-semibold">{fmtQty(t.monthlyUnits ?? 0)}</div></div>
                <div><div className="text-[#6b6b78]">Annual saving</div><div className="num font-semibold">{fmt(t.annualSaving)}</div></div>
                <div><div className="text-[#6b6b78]">Payback</div><div className="num font-semibold">{t.paybackYears.toFixed(1)} years</div></div>
              </div>
            </div>
          )}
        </div>
        <div>
          <SectionTitle>Summary</SectionTitle>
          <table className="num w-full border-collapse text-[12px]">
            <tbody>
              {internal && (
                <>
                  <SumRow label="Material cost (excl. VAT)" value={money(t.materialExVat)} />
                  <SumRow label="VAT on materials" value={money(t.materialVat)} />
                  <SumRow label="Material cost (incl. VAT)" value={money(t.materialIncVat)} />
                  <SumRow label="Additional charges" value={money(t.additionalCharges)} />
                  <SumRow label="Total cost" value={money(t.totalCost)} strong />
                  <SumRow label={`Gross profit (${sheet.marginPct}% margin)`} value={money(t.profit)} />
                </>
              )}
              <SumRow label="Selling price" value={money(t.sellingPrice)} strong={!internal} />
              {sheet.vatOnFinal && <SumRow label={`VAT (${sheet.vatRate}%)`} value={money(t.finalVat)} />}
            </tbody>
          </table>
          <div className="mt-2 flex items-center justify-between rounded-md bg-[#16161a] px-3 py-2.5 text-white">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider">Final price{sheet.vatOnFinal ? " (incl. VAT)" : ""}</span>
            <span className="num text-[15px] font-bold">{fmt(t.grandTotal)}</span>
          </div>
        </div>
      </section>

      {sheet.notes && (
        <section className="relative mt-6 avoid-break">
          <SectionTitle>Notes</SectionTitle>
          <p className="whitespace-pre-wrap text-[12px] text-[#33333a]">{sheet.notes}</p>
        </section>
      )}

      {/* Sign-off */}
      <section className="relative mt-10 grid grid-cols-3 gap-8 avoid-break">
        <SignBox label="Prepared by" name={meta.preparedBy} sub="Electrical Engineer" date={meta.preparedAt} signature={meta.preparedSignature} />
        <SignBox
          label="Approved by"
          name={approved ? meta.approval!.signatoryName ?? settings.approval.signatoryName : settings.approval.signatoryName}
          sub={approved ? meta.approval!.signatoryTitle ?? settings.approval.signatoryTitle : settings.approval.signatoryTitle}
          date={approved ? meta.approval!.decidedAt : null}
          signature={approved ? meta.approval!.signatureData : null}
        />
        <div className="flex items-end justify-center">
          {approved ? (
            <div className="rotate-[-8deg] rounded-md border-[3px] border-[#15803d] px-4 py-2 text-center text-[#15803d]">
              <div className="text-lg font-black tracking-[0.2em]">APPROVED</div>
              <div className="text-[10px] font-semibold">{fmtDate(meta.approval!.decidedAt)}</div>
            </div>
          ) : (
            <div className="text-center text-[11px] text-[#9b9ba8]">Not yet approved</div>
          )}
        </div>
      </section>
      {approved && meta.approval?.remarks && <p className="relative mt-4 text-[11.5px] text-[#55555f]"><b>Approval remarks:</b> {meta.approval.remarks}</p>}

      <footer className="relative mt-10 flex justify-between border-t border-[#e4e4ea] pt-3 text-[10px] text-[#8a8a96]">
        <span>BatteryLab Energy · Confidential</span>
        <span>Generated {fmtDate(new Date(), true)}</span>
      </footer>
    </article>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#e8682b]">{children}</h3>;
}

function InfoBlock({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="rounded-lg border border-[#e4e4ea] p-4">
      <SectionTitle>{title}</SectionTitle>
      <table className="w-full text-[12px]">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}><td className="w-28 py-0.5 align-top text-[#6b6b78]">{k}</td><td className="py-0.5 font-medium">{v || "—"}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SumRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <tr className={cn("border-b border-[#e4e4ea]", strong && "bg-[#f4f4f6] font-semibold")}>
      <td className="px-2 py-1.5">{label}</td>
      <td className="px-2 py-1.5 text-right">{value}</td>
    </tr>
  );
}

function SignBox({ label, name, sub, date, signature }: { label: string; name: string; sub?: string | null; date?: string | null; signature?: string | null }) {
  return (
    <div>
      <div className="flex h-16 items-end">{signature && <img src={signature} alt={`Signature of ${name}`} className="max-h-16 max-w-full object-contain" />}</div>
      <div className="border-t border-[#16161a] pt-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6b6b78]">{label}</div>
        <div className="font-semibold">{name}</div>
        {sub && <div className="text-[11px] text-[#6b6b78]">{sub}</div>}
        <div className="text-[11px] text-[#6b6b78]">Date: {date ? fmtDate(date) : "____________"}</div>
      </div>
    </div>
  );
}
