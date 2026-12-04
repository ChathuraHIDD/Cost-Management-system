"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { PackageSearch, Search } from "lucide-react";
import { fetcher } from "@/lib/client/api";
import { fmtDate } from "@/lib/format";
import { useCurrency } from "@/components/providers/currency";
import { Card, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { ACTION_LABEL, ACTION_TONE } from "@/lib/labels";

type Row = {
  id: string; action: string; oldPrice: number | null; newPrice: number | null; reason: string | null; createdAt: string;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  changedBy: { fullName: string } | null; product: { code: string; description: string; archived: boolean };
};

export default function ProductHistoryPage() {
  const { fmt } = useCurrency();
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const { data, error, mutate } = useSWR<{ history: Row[] }>("/api/products/history?take=1000", fetcher);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.history ?? []).filter((h) => (!action || h.action === action) && (!t || `${h.product.code} ${h.product.description} ${h.reason ?? ""} ${h.changedBy?.fullName ?? ""}`.toLowerCase().includes(t)));
  }, [data, q, action]);

  return (
    <div>
      <PageHeader title="Product history" subtitle="Every product created, edited, re-priced, deleted or restored — with who did it and why." />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search product, reason, user…" className="pl-9" />
          </div>
          <Select value={action} onChange={(e) => setAction(e.target.value)} className="w-48">
            <option value="">All changes</option>
            {Object.entries(ACTION_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </div>
        {error ? <div className="p-5"><ErrorBlock error={error} onRetry={() => mutate()} /></div> : !data ? <LoadingBlock /> : rows.length === 0 ? (
          <EmptyState icon={<PackageSearch className="h-6 w-6" />} title="No history found" />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">When</th>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">Change</th>
                  <th className="px-3 py-3 text-right">Old price</th>
                  <th className="px-3 py-3 text-right">New price</th>
                  <th className="px-3 py-3">By</th>
                  <th className="px-5 py-3">Reason / details</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((h) => (
                  <tr key={h.id} className="border-b border-line align-top last:border-0 hover:bg-surface-2">
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-muted">{fmtDate(h.createdAt, true)}</td>
                    <td className="px-3 py-3"><span className="font-mono text-xs font-semibold text-brand">{h.product.code}</span><div className="text-xs text-muted">{h.product.description}</div></td>
                    <td className="px-3 py-3"><Badge tone={ACTION_TONE[h.action]}>{ACTION_LABEL[h.action] ?? h.action}</Badge></td>
                    <td className="num px-3 py-3 text-right text-muted">{h.oldPrice !== null ? fmt(h.oldPrice) : "—"}</td>
                    <td className="num px-3 py-3 text-right font-semibold">{h.newPrice !== null ? fmt(h.newPrice) : "—"}</td>
                    <td className="px-3 py-3 text-muted">{h.changedBy?.fullName ?? "System"}</td>
                    <td className="max-w-sm px-5 py-3 text-xs">
                      {h.reason && <div>{h.reason}</div>}
                      {h.changes && <div className="mt-0.5 text-muted">{Object.keys(h.changes).join(", ")} changed</div>}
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
