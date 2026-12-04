"use client";
import { useState } from "react";
import useSWR from "swr";
import { ChevronLeft, ChevronRight, ScrollText, Search } from "lucide-react";
import { fetcher } from "@/lib/client/api";
import { fmtDate } from "@/lib/format";
import { Card, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

type Row = { id: string; action: string; entity: string; summary: string; reason: string | null; createdAt: string; user: { fullName: string; username: string } | null };
const TONE: Record<string, "success" | "danger" | "info" | "warning" | "brand" | "neutral"> = {
  CREATE: "success", APPROVE: "success", DELETE: "danger", DECLINE: "danger", LOCKED: "danger", UPDATE: "info", SUBMIT: "brand", WITHDRAW: "warning", RESTORE: "brand",
};

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [entity, setEntity] = useState("");
  const { data, error, mutate } = useSWR<{ items: Row[]; total: number; pages: number }>(`/api/audit?page=${page}&q=${encodeURIComponent(query)}&entity=${entity}`, fetcher);

  return (
    <div>
      <PageHeader title="Audit log" subtitle="A permanent record of every important action in the system." />
      <Card>
        <form className="flex flex-wrap items-center gap-3 border-b border-line p-4" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(q); }}>
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search summary, reason or username, then press Enter" className="pl-9" />
          </div>
          <Select value={entity} onChange={(e) => { setPage(1); setEntity(e.target.value); }} className="w-44">
            <option value="">All areas</option>
            {["Project", "Approval", "Product", "User", "Settings"].map((x) => <option key={x}>{x}</option>)}
          </Select>
        </form>
        {error ? <div className="p-5"><ErrorBlock error={error} onRetry={() => mutate()} /></div> : !data ? <LoadingBlock /> : data.items.length === 0 ? <EmptyState icon={<ScrollText className="h-6 w-6" />} title="No entries" /> : (
          <>
            <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                    <th className="px-5 py-3">When</th><th className="px-3 py-3">User</th><th className="px-3 py-3">Action</th><th className="px-3 py-3">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr key={r.id} className="border-b border-line align-top last:border-0">
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-muted">{fmtDate(r.createdAt, true)}</td>
                      <td className="px-3 py-3">{r.user ? <><div className="font-medium">{r.user.fullName}</div><div className="text-xs text-muted">@{r.user.username}</div></> : <span className="text-muted">System</span>}</td>
                      <td className="px-3 py-3"><Badge tone={TONE[r.action] ?? "neutral"}>{r.action}</Badge><div className="mt-1 text-xs text-muted">{r.entity}</div></td>
                      <td className="px-3 py-3">{r.summary}{r.reason && <div className="mt-0.5 text-xs italic text-muted">Reason: {r.reason}</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted">
              <span>{data.total.toLocaleString()} entries · page {page} of {data.pages}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /> Prev</Button>
                <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
