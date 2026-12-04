"use client";
import Link from "next/link";
import useSWR from "swr";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, CheckCircle2, ClipboardCheck, Clock, FilePlus2, FileText, Package, Users, XCircle, Wallet } from "lucide-react";
import { fetcher } from "@/lib/client/api";
import { fmtDate, fmtRelative } from "@/lib/format";
import { useSession } from "@/components/providers/session";
import { useCurrency } from "@/components/providers/currency";
import { Card, CardHeader, EmptyState, ErrorBlock, LoadingBlock, PageHeader, Stat } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type FinanceData = {
  role: "FINANCE";
  stats: { pending: number; approvedMonth: number; declinedMonth: number; approvedValue: number };
  pendingList: { id: string; revision: number; submittedAt: string; submittedTotal: number; project: { refNo: string; customerName: string }; submittedBy: { fullName: string } }[];
};
type WorkData = {
  role: "ADMIN" | "ENGINEER";
  counts: Record<string, number>;
  recent: { id: string; refNo: string; status: string; customerName: string; sellingPrice: number; updatedAt: string; owner: { fullName: string } }[];
  products: number;
  users: number | null;
  approvedValueMonth: number;
};

function Denied() {
  const p = useSearchParams();
  if (!p.get("denied")) return null;
  return <div className="mb-6 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">You don&apos;t have access to that page.</div>;
}

export default function DashboardPage() {
  const user = useSession();
  const { fmt } = useCurrency();
  const { data, error, mutate } = useSWR<FinanceData | WorkData>("/api/dashboard", fetcher);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div>
      <Suspense><Denied /></Suspense>
      <PageHeader
        eyebrow={fmtDate(new Date())}
        title={`${greet}, ${user.fullName.split(" ")[0]}`}
        subtitle={user.role === "FINANCE" ? "Review and sign off project cost approvals." : "Here's what's happening with your solar projects."}
        actions={user.role === "FINANCE" ? (
          <Link href="/approvals"><Button><ClipboardCheck className="h-4 w-4" /> Review approvals</Button></Link>
        ) : (
          <Link href="/projects/new"><Button><FilePlus2 className="h-4 w-4" /> New project</Button></Link>
        )}
      />
      {error ? <ErrorBlock error={error} onRetry={() => mutate()} /> : !data ? <LoadingBlock /> : data.role === "FINANCE" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Awaiting your approval" value={data.stats.pending} icon={<Clock className="h-5 w-5" />} tone="warning" />
            <Stat label="Approved this month" value={data.stats.approvedMonth} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" />
            <Stat label="Declined this month" value={data.stats.declinedMonth} icon={<XCircle className="h-5 w-5" />} tone="danger" />
            <Stat label="Approved value this month" value={fmt(data.stats.approvedValue, { decimals: 0 })} icon={<Wallet className="h-5 w-5" />} tone="brand" />
          </div>
          <Card className="mt-6">
            <CardHeader title="Waiting for approval" subtitle="Oldest requests first" actions={<Link href="/approvals" className="text-sm font-semibold text-brand">View all</Link>} />
            {data.pendingList.length === 0 ? (
              <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="No pending approvals" body="New requests from engineers will appear here." />
            ) : (
              <ul className="divide-y divide-line">
                {data.pendingList.map((a) => (
                  <li key={a.id}>
                    <Link href={`/approvals/${a.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-surface-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold">{a.project.refNo} · {a.project.customerName}</div>
                        <div className="text-xs text-muted">Rev {a.revision} · {a.submittedBy.fullName} · {fmtRelative(a.submittedAt)}</div>
                      </div>
                      <div className="num text-sm font-semibold">{fmt(a.submittedTotal, { decimals: 0 })}</div>
                      <ArrowRight className="h-4 w-4 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Draft projects" value={data.counts.DRAFT} icon={<FileText className="h-5 w-5" />} />
            <Stat label="Pending approval" value={data.counts.PENDING} icon={<Clock className="h-5 w-5" />} tone="warning" />
            <Stat label="Approved" value={data.counts.APPROVED} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" hint={`${fmt(data.approvedValueMonth, { decimals: 0 })} this month`} />
            {data.role === "ADMIN" ? (
              <Stat label="Active users" value={data.users ?? 0} icon={<Users className="h-5 w-5" />} tone="brand" hint={`${data.products} products in catalogue`} />
            ) : (
              <Stat label="Declined" value={data.counts.DECLINED} icon={<XCircle className="h-5 w-5" />} tone="danger" hint={`${data.products} products in catalogue`} />
            )}
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
            <Card>
              <CardHeader title="Recent projects" actions={<Link href="/projects" className="text-sm font-semibold text-brand">All projects</Link>} />
              {data.recent.length === 0 ? (
                <EmptyState icon={<FileText className="h-6 w-6" />} title="No projects yet" body="Create your first project cost sheet." action={<Link href="/projects/new"><Button size="sm">New project</Button></Link>} />
              ) : (
                <ul className="divide-y divide-line">
                  {data.recent.map((p) => (
                    <li key={p.id}>
                      <Link href={`/projects/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-surface-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">{p.customerName}</div>
                          <div className="text-xs text-muted">{p.refNo}{data.role === "ADMIN" ? ` · ${p.owner.fullName}` : ""} · updated {fmtRelative(p.updatedAt)}</div>
                        </div>
                        <StatusBadge status={p.status} />
                        <div className="num w-36 text-right text-sm font-semibold">{fmt(p.sellingPrice, { decimals: 0 })}</div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <div className="text-sm font-semibold">Quick actions</div>
              <div className="mt-4 grid gap-2">
                {[
                  { href: "/projects/new", icon: FilePlus2, t: "Create project cost sheet" },
                  { href: "/calculator", icon: Wallet, t: "Open cost calculator" },
                  { href: "/products", icon: Package, t: "Manage products & prices" },
                  { href: "/history", icon: ClipboardCheck, t: "Approval history" },
                ].map((a) => (
                  <Link key={a.href} href={a.href} className="flex items-center gap-3 rounded-lg border border-line px-3.5 py-3 text-sm font-medium hover:border-brand/40 hover:bg-brand-soft">
                    <a.icon className="h-4 w-4 text-brand" /> {a.t}
                    <ArrowRight className="ml-auto h-4 w-4 text-muted" />
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
