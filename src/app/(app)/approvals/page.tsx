"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { ClipboardCheck, Search } from "lucide-react";
import { fetcher } from "@/lib/client/api";
import { cn, fmtDate, fmtRelative } from "@/lib/format";
import { useCurrency } from "@/components/providers/currency";
import { Card, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export type ApprovalRow = {
  id: string; revision: number; status: string; submittedAt: string; decidedAt: string | null; submittedTotal: number; approvedTotal: number | null;
  decisionRemarks: string; signatoryName: string | null; engineerNote: string;
  project: { id: string; refNo: string; customerName: string; systemSize: string; inverter: string };
  submittedBy: { fullName: string }; decidedBy: { fullName: string } | null;
};
const TABS = [{ k: "PENDING", l: "Pending" }, { k: "APPROVED", l: "Approved" }, { k: "DECLINED", l: "Declined" }, { k: "WITHDRAWN", l: "Withdrawn" }, { k: "", l: "All" }];

export default function ApprovalsPage() {
  const { fmt } = useCurrency();
  const [tab, setTab] = useState("PENDING");
  const [q, setQ] = useState("");
  const { data, error, mutate } = useSWR<{ approvals: ApprovalRow[] }>("/api/approvals", fetcher, { refreshInterval: 30000 });
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.approvals ?? []).filter((a) => (!tab || a.status === tab) && (!t || `${a.project.refNo} ${a.project.customerName} ${a.submittedBy.fullName}`.toLowerCase().includes(t)));
  }, [data, tab, q]);
  const count = (k: string) => (data?.approvals ?? []).filter((a) => !k || a.status === k).length;

  return (
    <div>
      <PageHeader title="Approval requests" subtitle="Review project cost sheets submitted by engineers, adjust them if needed, and sign off." />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
          <div className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
            {TABS.map((t) => (
              <button key={t.k} onClick={() => setTab(t.k)} className={cn("rounded-md px-3 py-1.5 text-xs font-semibold transition", tab === t.k ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}>
                {t.l} <span className="ml-1 text-muted">{data ? count(t.k) : ""}</span>
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ref no, customer, engineer…" className="pl-9" />
          </div>
        </div>
        {error ? <div className="p-5"><ErrorBlock error={error} onRetry={() => mutate()} /></div> : !data ? <LoadingBlock /> : rows.length === 0 ? (
          <EmptyState icon={<ClipboardCheck className="h-6 w-6" />} title={tab === "PENDING" ? "Nothing waiting for approval" : "No requests found"} />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">Project</th>
                  <th className="px-3 py-3">Engineer</th>
                  <th className="px-3 py-3">Submitted</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Submitted price</th>
                  <th className="px-5 py-3 text-right">Approved price</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                    <td className="px-5 py-3">
                      <Link href={`/approvals/${a.id}`} className="font-medium hover:underline">{a.project.customerName}</Link>
                      <div className="font-mono text-xs text-muted">{a.project.refNo} · rev {a.revision}</div>
                    </td>
                    <td className="px-3 py-3 text-muted">{a.submittedBy.fullName}</td>
                    <td className="px-3 py-3 text-muted" title={fmtDate(a.submittedAt, true)}>{fmtRelative(a.submittedAt)}</td>
                    <td className="px-3 py-3"><StatusBadge status={a.status} /></td>
                    <td className="num px-3 py-3 text-right">{fmt(a.submittedTotal)}</td>
                    <td className="num px-5 py-3 text-right font-semibold">{a.approvedTotal !== null ? fmt(a.approvedTotal) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
