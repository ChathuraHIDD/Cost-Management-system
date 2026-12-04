"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import useSWR from "swr";
import { useTheme } from "next-themes";
import {
  Bell, BookOpenCheck, Calculator, ChevronDown, ClipboardCheck, FolderKanban, History, KeyRound, LayoutDashboard,
  LogOut, Menu, Moon, Package, ScrollText, Settings, Sun, Users, X, PackageSearch,
} from "lucide-react";
import { cn, fmtRelative } from "@/lib/format";
import { api, fetcher } from "@/lib/client/api";
import { Logo } from "@/components/logo";
import { Credit } from "@/components/credit";
import { ROLE_LABEL } from "@/components/ui/badge";
import { useSession } from "@/components/providers/session";
import { useCurrency } from "@/components/providers/currency";
import { useConfirm } from "@/components/providers/confirm";
import { useDirty } from "@/components/providers/dirty";

type Role = "ADMIN" | "ENGINEER" | "FINANCE";
type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; roles: Role[] };
const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["ADMIN", "ENGINEER", "FINANCE"] },
      { href: "/projects", label: "Projects", icon: FolderKanban, roles: ["ADMIN", "ENGINEER"] },
      { href: "/products", label: "Products", icon: Package, roles: ["ADMIN", "ENGINEER"] },
      { href: "/products/history", label: "Product history", icon: PackageSearch, roles: ["ADMIN", "ENGINEER"] },
      { href: "/calculator", label: "Cost calculator", icon: Calculator, roles: ["ADMIN", "ENGINEER", "FINANCE"] },
    ],
  },
  {
    section: "Approvals",
    items: [
      { href: "/approvals", label: "Approval requests", icon: ClipboardCheck, roles: ["ADMIN", "FINANCE"] },
      { href: "/history", label: "Approval history", icon: History, roles: ["ADMIN", "ENGINEER", "FINANCE"] },
    ],
  },
  {
    section: "Administration",
    items: [
      { href: "/admin/users", label: "User management", icon: Users, roles: ["ADMIN"] },
      { href: "/admin/settings", label: "System settings", icon: Settings, roles: ["ADMIN"] },
      { href: "/admin/audit", label: "Audit log", icon: ScrollText, roles: ["ADMIN"] },
    ],
  },
];

function useGuardedNav() {
  const router = useRouter();
  const { isDirty } = useDirty();
  const confirm = useConfirm();
  return async (href: string, e?: React.MouseEvent) => {
    if (!isDirty()) return true;
    e?.preventDefault();
    const r = await confirm({ title: "Leave without saving?", message: "You have unsaved changes on this page. They will be lost if you leave.", confirmText: "Discard changes", tone: "danger" });
    if (r.ok) router.push(href);
    return false;
  };
}

function GuardedLink({ href, className, children, onNavigate }: { href: string; className?: string; children: ReactNode; onNavigate?: () => void }) {
  const guard = useGuardedNav();
  return (
    <Link
      href={href}
      className={className}
      onClick={async (e) => {
        if (await guard(href, e)) onNavigate?.();
      }}
    >
      {children}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const user = useSession();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => setMobileOpen(false), [pathname]);

  const allHrefs = NAV.flatMap((s) => s.items.map((i) => i.href));
  const isActive = (href: string) => {
    const match = pathname === href || pathname.startsWith(href + "/");
    if (!match) return false;
    // prefer the most specific nav entry
    return !allHrefs.some((h) => h !== href && h.startsWith(href + "/") && (pathname === h || pathname.startsWith(h + "/")));
  };

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex h-16 items-center border-b border-line px-5">
        <Link href="/dashboard" aria-label="Dashboard"><Logo className="h-9" /></Link>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-3 py-4">
        {NAV.map((s) => {
          const items = s.items.filter((i) => i.roles.includes(user.role));
          if (!items.length) return null;
          return (
            <div key={s.section} className="mb-5">
              <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{s.section}</div>
              <ul className="space-y-0.5">
                {items.map((i) => {
                  const active = isActive(i.href);
                  return (
                    <li key={i.href}>
                      <GuardedLink
                        href={i.href}
                        onNavigate={() => setMobileOpen(false)}
                        className={cn(
                          "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                          active ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-2 hover:text-fg",
                        )}
                      >
                        <i.icon className={cn("h-[18px] w-[18px]", active ? "text-brand" : "text-muted group-hover:text-fg")} />
                        {i.label}
                      </GuardedLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="border-t border-line p-4 text-[11px] leading-relaxed text-muted">
        <div className="font-semibold text-fg">Solar Project Cost Management</div>
        Confidential · Internal use only
        <Credit className="mt-2 border-t border-line pt-2 text-[10.5px]" />
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-surface lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-line bg-surface shadow-2xl">
            <button className="absolute right-3 top-4 rounded-lg p-1.5 text-muted hover:bg-surface-2" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-md sm:px-6">
          <button className="rounded-lg p-2 text-muted hover:bg-surface-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <div className="hidden min-[420px]:block lg:hidden"><Logo className="h-7" /></div>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <CurrencySwitch />
            <ThemeToggle />
            <Notifications />
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

function CurrencySwitch() {
  const { currency, setCurrency, rate, rateInfo } = useCurrency();
  const title = rate
    ? `1 USD = Rs ${rate.toFixed(2)} (${rateInfo?.source === "live" ? "live rate" : rateInfo?.source === "manual" ? "manual rate" : "fallback rate"})`
    : "Loading exchange rate…";
  return (
    <div className="flex items-center rounded-lg border border-line bg-surface-2 p-0.5 text-xs font-semibold" title={title}>
      {(["LKR", "USD"] as const).map((c) => (
        <button
          key={c}
          onClick={() => setCurrency(c)}
          disabled={c === "USD" && !rate}
          className={cn("whitespace-nowrap rounded-md px-2 py-1.5 transition disabled:opacity-40 sm:px-2.5", currency === c ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}
        >
          <span className="hidden sm:inline">{c === "LKR" ? "Rs " : "$ "}</span>{c}
        </button>
      ))}
    </div>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";
  return (
    <button onClick={() => setTheme(dark ? "light" : "dark")} className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Toggle theme" title={dark ? "Light mode" : "Dark mode"}>
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

type Notif = { id: string; title: string; body: string; link: string | null; read: boolean; createdAt: string };

function useOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOut(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, onOut]);
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const guard = useGuardedNav();
  useOutside(ref, () => setOpen(false));
  const { data, mutate } = useSWR<{ items: Notif[]; unread: number }>("/api/notifications", fetcher, { refreshInterval: 30000 });
  const markAll = async () => { await api("/api/notifications", { body: {} }); mutate(); };
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {!!data?.unread && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-ember px-1 text-[10px] font-bold text-white">{data.unread > 9 ? "9+" : data.unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-sm font-semibold">Notifications</span>
            {!!data?.unread && <button className="text-xs font-semibold text-brand" onClick={markAll}>Mark all read</button>}
          </div>
          <div className="scroll-thin max-h-96 overflow-y-auto">
            {!data?.items.length ? (
              <div className="px-4 py-10 text-center text-sm text-muted">You&apos;re all caught up.</div>
            ) : (
              data.items.map((n) => (
                <button
                  key={n.id}
                  onClick={async () => {
                    setOpen(false);
                    if (!n.read) api("/api/notifications", { body: { ids: [n.id] } }).then(() => mutate());
                    if (n.link && (await guard(n.link))) router.push(n.link);
                  }}
                  className={cn("flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface-2", !n.read && "bg-brand-soft/50")}
                >
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand")} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{n.title}</span>
                    {n.body && <span className="mt-0.5 block truncate text-xs text-muted">{n.body}</span>}
                    <span className="mt-1 block text-[11px] text-muted">{fmtRelative(n.createdAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const user = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const confirm = useConfirm();
  const { isDirty } = useDirty();
  useOutside(ref, () => setOpen(false));
  const initials = user.fullName.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  const logout = async () => {
    setOpen(false);
    const r = await confirm({
      title: "Sign out?",
      message: isDirty() ? "You have unsaved changes. They will be lost if you sign out." : "You will need to sign in again to continue.",
      confirmText: "Sign out",
      tone: isDirty() ? "danger" : "default",
    });
    if (!r.ok) return;
    await api("/api/auth/logout", { body: {} }).catch(() => {});
    window.location.href = "/login";
  };

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-surface-2">
        <span className="brand-gradient flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white">{initials}</span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-36 truncate text-sm font-medium leading-tight">{user.fullName}</span>
          <span className="block text-[11px] leading-tight text-muted">{ROLE_LABEL[user.role]}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-muted sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-2xl">
          <div className="px-3 py-2.5">
            <div className="truncate text-sm font-semibold">{user.fullName}</div>
            <div className="truncate text-xs text-muted">@{user.username}</div>
          </div>
          <div className="my-1 h-px bg-line" />
          <GuardedLink href="/account" onNavigate={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
            <KeyRound className="h-4 w-4 text-muted" /> {user.role === "FINANCE" ? "Change password" : "Account & password"}
          </GuardedLink>
          {user.role !== "FINANCE" && (
            <GuardedLink href="/history" onNavigate={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2">
              <BookOpenCheck className="h-4 w-4 text-muted" /> My approvals
            </GuardedLink>
          )}
          <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger-soft">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
