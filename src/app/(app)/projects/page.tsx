"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { FilePlus2, FolderKanban, Search } from "lucide-react";
import { fetcher } from "@/lib/client/api";
import { cn, fmtDate } from "@/lib/format";
import { useSession } from "@/components/providers/session";
import { useCurrency } from "@/components/providers/currency";
import { Card, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Row = {
  id: string; refNo: string; status: string; customerName: string; systemSize: string; inverter: string; totalCost: number; sellingPrice: number;
  marginPct: number; updatedAt: string; createdAt: string; owner: { fullName: string }; _count: { items: number };
};
const TABS = [
  { k: "", l: "All" }, { k: "DRAFT", l: "Drafts" }, { k: "PENDING", l: "Pending" }, { k: "APPROVED", l: "Approved" }, { k: "DECLINED", l: "Declined" },
];

export default function ProjectsPage() {
  const user = useSession();
  const { fmt } = useCurrency();
  const [tab, setTab] = useState("");
  const [q, setQ] = useState("");
  const { data, error, mutate } = useSWR<{ projects: Row[] }>("/api/projects", fetcher);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.projects ?? []).filter(
      (p) => (!tab || p.status === tab) && (!t || `${p.refNo} ${p.customerName} ${p.systemSize} ${p.inverter} ${p.owner.fullName}`.toLowerCase().includes(t)),
    );
  }, [data, tab, q]);
  const count = (k: string) => (data?.projects ?? []).filter((p) => !k || p.status === k).length;

  return (
    <div>
      <PageHeader
        title="Projects"
        subtitle={user.role === "ADMIN" ? "All project cost sheets across engineers." : "Your project cost sheets."}
        actions={<Link href="/projects/new"><Button><FilePlus2 className="h-4 w-4" /> New project</Button></Link>}
      />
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
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer, ref no…" className="pl-9" />
          </div>
        </div>
        {error ? <div className="p-5"><ErrorBlock error={error} onRetry={() => mutate()} /></div> : !data ? <LoadingBlock /> : rows.length === 0 ? (
          <EmptyState icon={<FolderKanban className="h-6 w-6" />} title={data.projects.length ? "No matching projects" : "No projects yet"} body={data.projects.length ? "Try a different search or filter." : "Create a project to build its bill of materials and price it."} />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">Ref no</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">System</th>
                  {user.role === "ADMIN" && <th className="px-3 py-3">Engineer</th>}
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Total cost</th>
                  <th className="px-3 py-3 text-right">Final price</th>
                  <th className="px-5 py-3 text-right">Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                    <td className="px-5 py-3"><Link href={`/projects/${p.id}`} className="font-mono text-xs font-semibold text-brand hover:underline">{p.refNo}</Link></td>
                    <td className="px-3 py-3"><Link href={`/projects/${p.id}`} className="font-medium hover:underline">{p.customerName}</Link><div className="text-xs text-muted">{p._count.items} items</div></td>
                    <td className="px-3 py-3 text-muted">{[p.systemSize, p.inverter].filter(Boolean).join(" · ") || "—"}</td>
                    {user.role === "ADMIN" && <td className="px-3 py-3 text-muted">{p.owner.fullName}</td>}
                    <td className="px-3 py-3"><StatusBadge status={p.status} /></td>
                    <td className="num px-3 py-3 text-right">{fmt(p.totalCost)}</td>
                    <td className="num px-3 py-3 text-right font-semibold">{fmt(p.sellingPrice)}</td>
                    <td className="px-5 py-3 text-right text-xs text-muted">{fmtDate(p.updatedAt)}</td>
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
