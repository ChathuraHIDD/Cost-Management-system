/* eslint-disable @next/next/no-img-element */
import { Logo } from "@/components/logo";
import { Credit } from "@/components/credit";
import { ShieldCheck, Sun, Zap } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-[#0d0d10] lg:block">
        <div className="brand-gradient absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full opacity-25 blur-3xl" />
        <div className="brand-gradient absolute -bottom-52 right-[-120px] h-[460px] w-[460px] rounded-full opacity-20 blur-3xl" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <img src="/brand/logo-dark.png" alt="BatteryLab" className="h-14 w-auto self-start" />
          <div className="max-w-lg">
            <h1 className="text-4xl font-semibold leading-tight tracking-tight">
              Solar project costing, <span className="brand-text">approved with confidence.</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-white/65">
              Build bills of materials from the live product catalogue, price every project with the right margin and route it to the Finance Director for signed approval.
            </p>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {[
                { icon: Sun, t: "Live catalogue", d: "Searchable products & prices" },
                { icon: Zap, t: "Instant pricing", d: "20 / 25 / 30 % or custom margins" },
                { icon: ShieldCheck, t: "Signed approvals", d: "Separate, audited workflow" },
              ].map((f) => (
                <div key={f.t} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <f.icon className="h-5 w-5 text-[#f7932e]" />
                  <div className="mt-3 text-sm font-semibold">{f.t}</div>
                  <div className="mt-1 text-xs text-white/55">{f.d}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-end justify-between gap-6 text-xs text-white/40">
            <div>© {new Date().getFullYear()} BatteryLab · Confidential system — authorised personnel only</div>
            <Credit tone="inverse" className="shrink-0 text-right" />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center bg-bg px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo className="h-12" /></div>
          {children}
          <Credit className="mt-10 border-t border-line pt-4 text-center text-xs text-muted lg:hidden" />
        </div>
      </div>
    </div>
  );
}
