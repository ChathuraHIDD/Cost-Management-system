import type { ReactNode } from "react";
import { cn } from "@/lib/format";

type Tone = "neutral" | "brand" | "success" | "danger" | "warning" | "info";
const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted border-line",
  brand: "bg-brand-soft text-brand border-brand/25",
  success: "bg-success-soft text-success border-success/25",
  danger: "bg-danger-soft text-danger border-danger/25",
  warning: "bg-warning-soft text-warning border-warning/25",
  info: "bg-info-soft text-info border-info/25",
};

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold", tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

const STATUS: Record<string, { tone: Tone; label: string }> = {
  DRAFT: { tone: "neutral", label: "Draft" },
  PENDING: { tone: "warning", label: "Pending approval" },
  APPROVED: { tone: "success", label: "Approved" },
  DECLINED: { tone: "danger", label: "Declined" },
  WITHDRAWN: { tone: "neutral", label: "Withdrawn" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { tone: "neutral" as Tone, label: status };
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

export const ROLE_LABEL: Record<string, string> = { ADMIN: "Administrator", ENGINEER: "Electrical Engineer", FINANCE: "Finance Director" };

export function RoleBadge({ role }: { role: string }) {
  const tone: Tone = role === "ADMIN" ? "brand" : role === "FINANCE" ? "info" : "neutral";
  return <Badge tone={tone}>{ROLE_LABEL[role] ?? role}</Badge>;
}
