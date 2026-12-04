"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { Download, History as HistoryIcon, Search } from "lucide-react";
import { fetcher } from "@/lib/client/api";
import { cn, downloadCsv, fmtDate } from "@/lib/format";
import { useSession } from "@/components/providers/session";
import { useCurrency } from "@/components/providers/currency";
import { Card, EmptyState, ErrorBlock, LoadingBlock, PageHeader, Stat } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApprovalRow } from "../approvals/page";

const TABS = [{ k: "", l: "All decisions" }, { k: "APPROVED", l: "Approved" }, { k: "DECLINED", l: "Declined" }, { k: "WITHDRAWN", l: "Withdrawn" }, { k: "PENDING", l: "Pending" }];

export default function HistoryPage() {
  const user = useSession();
  const { fmt, currency, toDisplay } = useCurrency();
  const [tab, setTab] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, error, mutate } = useSWR<{ approvals: ApprovalRow[] }>("/api/approvals", fetcher);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    const f = from ? new Date(from + "T00:00:00").getTime() : -Infinity;
    const tt = to ? new Date(to + "T23:59:59").getTime() : Infinity;
    return (data?.approvals ?? []).filter((a) => {
      const d = new Date(a.decidedAt ?? a.submittedAt).getTime();
      return (!tab || a.status === tab) && d >= f && d <= tt && (!t || `${a.project.refNo} ${a.project.customerName} ${a.submittedBy.fullName} ${a.decisionRemarks}`.toLowerCase().includes(t));
    });
  }, [data, tab, q, from, to]);

  const approvedValue = rows.filter((r) => r.status === "APPROVED").reduce((s, r) => s + (r.approvedTotal ?? 0), 0);
  const docLink = (a: ApprovalRow) => (user.role === "ENGINEER" ? `/projects/${a.project.id}/report?approval=${a.id}` : `/approvals/${a.id}/report`);
  const openLink = (a: ApprovalRow) => (user.role === "ENGINEER" ? `/projects/${a.project.id}` : `/approvals/${a.id}`);

  const exportCsv = () =>
    downloadCsv(`approval-history-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Ref no", "Revision", "Customer", "Engineer", "Status", "Submitted", "Decided", "Decided by", `Submitted price (${currency})`, `Approved price (${currency})`, "Remarks"],
      ...rows.map((a) => [
        a.project.refNo, a.revision, a.project.customerName, a.submittedBy.fullName, a.status, fmtDate(a.submittedAt, true), fmtDate(a.decidedAt, true),
        a.signatoryName ?? a.decidedBy?.fullName ?? "", toDisplay(a.submittedTotal).toFixed(2), a.approvedTotal !== null ? toDisplay(a.approvedTotal).toFixed(2) : "", a.decisionRemarks,
      ]),
    ]);

  return (
    <div>
      <PageHeader
        title="Approval history"
        subtitle={user.role === "ENGINEER" ? "Every approval request you have sent, and its outcome." : "Every approval request and decision on record."}
        actions={<Button variant="outline" onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" /> Export CSV</Button>}
      />
      {data && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Stat label="Approved" value={data.approvals.filter((a) => a.status === "APPROVED").length} tone="success" />
          <Stat label="Declined" value={data.approvals.filter((a) => a.status === "DECLINED").length} tone="danger" />
          <Stat label="Approved value (filtered)" value={fmt(approvedValue, { decimals: 0 })} tone="brand" />
        </div>
      )}
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
            {TABS.map((t) => (
              <button key={t.k} onClick={() => setTab(t.k)} className={cn("rounded-md px-3 py-1.5 text-xs font-semibold transition", tab === t.k ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}>{t.l}</button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" aria-label="From date" />
            <span className="text-xs text-muted">to</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" aria-label="To date" />
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="pl-9" />
            </div>
          </div>
        </div>
        {error ? <div className="p-5"><ErrorBlock error={error} onRetry={() => mutate()} /></div> : !data ? <LoadingBlock /> : rows.length === 0 ? (
          <EmptyState icon={<HistoryIcon className="h-6 w-6" />} title="No records found" />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">Project</th>
                  {user.role !== "ENGINEER" && <th className="px-3 py-3">Engineer</th>}
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Decision</th>
                  <th className="px-3 py-3 text-right">Submitted</th>
                  <th className="px-3 py-3 text-right">Approved</th>
                  <th className="px-5 py-3 text-right">Document</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-line align-top last:border-0 hover:bg-surface-2">
                    <td className="px-5 py-3">
                      <Link href={openLink(a)} className="font-medium hover:underline">{a.project.customerName}</Link>
                      <div className="font-mono text-xs text-muted">{a.project.refNo} · rev {a.revision} · {fmtDate(a.submittedAt)}</div>
                    </td>
                    {user.role !== "ENGINEER" && <td className="px-3 py-3 text-muted">{a.submittedBy.fullName}</td>}
                    <td className="px-3 py-3"><StatusBadge status={a.status} /></td>
                    <td className="max-w-xs px-3 py-3 text-xs">
                      {a.decidedAt ? <div className="text-muted">{fmtDate(a.decidedAt, true)}{a.status !== "WITHDRAWN" && ` · ${a.signatoryName ?? a.decidedBy?.fullName ?? ""}`}</div> : <span className="text-muted">—</span>}
                      {a.decisionRemarks && <div className="mt-0.5 line-clamp-2">{a.decisionRemarks}</div>}
                    </td>
                    <td className="num px-3 py-3 text-right">{fmt(a.submittedTotal)}</td>
                    <td className="num px-3 py-3 text-right font-semibold">{a.approvedTotal !== null ? fmt(a.approvedTotal) : "—"}</td>
                    <td className="px-5 py-3 text-right">
                      {a.status === "APPROVED" ? <Link href={docLink(a)} className="text-xs font-semibold text-brand hover:underline">View signed</Link> : <span className="text-xs text-muted">—</span>}
                    </td>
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
