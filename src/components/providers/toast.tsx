"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/lib/format";

type Tone = "success" | "error" | "info";
type Toast = { id: number; tone: Tone; title: string; body?: string };
type Ctx = { toast: (t: { tone?: Tone; title: string; body?: string }) => void; success: (title: string, body?: string) => void; error: (e: unknown, title?: string) => void };

const ToastCtx = createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const remove = useCallback((id: number) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const toast = useCallback<Ctx["toast"]>(
    ({ tone = "info", title, body }) => {
      const id = Date.now() + Math.random();
      setItems((x) => [...x.slice(-3), { id, tone, title, body }]);
      setTimeout(() => remove(id), tone === "error" ? 7000 : 4000);
    },
    [remove],
  );
  const success = useCallback((title: string, body?: string) => toast({ tone: "success", title, body }), [toast]);
  const error = useCallback(
    (e: unknown, title = "Action failed") => toast({ tone: "error", title, body: e instanceof Error ? e.message : typeof e === "string" ? e : undefined }),
    [toast],
  );
  return (
    <ToastCtx.Provider value={{ toast, success, error }}>
      {children}
      <div className="no-print pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(92vw,380px)] flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-surface p-4 shadow-2xl">
            {t.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
            ) : t.tone === "error" ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            ) : (
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" />
            )}
            <div className="min-w-0 flex-1">
              <div className={cn("text-sm font-semibold")}>{t.title}</div>
              {t.body && <div className="mt-0.5 text-sm text-muted">{t.body}</div>}
            </div>
            <button onClick={() => remove(t.id)} className="text-muted hover:text-fg" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const c = useContext(ToastCtx);
  if (!c) throw new Error("useToast outside provider");
  return c;
}
