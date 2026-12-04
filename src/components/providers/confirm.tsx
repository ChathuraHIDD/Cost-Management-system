"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/input";

type Options = {
  title: string;
  message?: ReactNode;
  confirmText?: string;
  tone?: "danger" | "default";
  /** "required": a reason (3+ chars) must be entered; "optional": may be entered. */
  reason?: "required" | "optional";
  reasonLabel?: string;
  reasonPlaceholder?: string;
};
type Result = { ok: boolean; reason: string };
type Ctx = (o: Options) => Promise<Result>;

const ConfirmCtx = createContext<Ctx | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Options | null>(null);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const resolver = useRef<((r: Result) => void) | null>(null);

  const confirm = useCallback<Ctx>((o) => {
    setOpts(o);
    setReason("");
    setTouched(false);
    return new Promise<Result>((res) => (resolver.current = res));
  }, []);

  const close = (ok: boolean) => {
    if (ok && opts?.reason === "required" && reason.trim().length < 3) {
      setTouched(true);
      return;
    }
    resolver.current?.({ ok, reason: reason.trim() });
    resolver.current = null;
    setOpts(null);
  };

  const danger = opts?.tone === "danger";
  const reasonError = touched && opts?.reason === "required" && reason.trim().length < 3 ? "Please give a reason (at least 3 characters)." : null;

  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal
        open={!!opts}
        onClose={() => close(false)}
        size="sm"
        title={
          <span className="flex items-center gap-2.5">
            {danger ? <AlertTriangle className="h-5 w-5 text-danger" /> : <HelpCircle className="h-5 w-5 text-brand" />}
            {opts?.title}
          </span>
        }
        footer={
          <>
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={danger ? "danger" : "primary"} onClick={() => close(true)} data-autofocus={opts?.reason ? undefined : true}>
              {opts?.confirmText ?? "Yes, continue"}
            </Button>
          </>
        }
      >
        {opts?.message && <div className="text-sm leading-relaxed text-muted">{opts.message}</div>}
        {opts?.reason && (
          <Field label={opts.reasonLabel ?? "Reason"} required={opts.reason === "required"} error={reasonError} className="mt-4">
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={opts.reasonPlaceholder ?? "Briefly explain why…"}
              maxLength={500}
              rows={3}
              data-autofocus
            />
          </Field>
        )}
      </Modal>
    </ConfirmCtx.Provider>
  );
}

export function useConfirm() {
  const c = useContext(ConfirmCtx);
  if (!c) throw new Error("useConfirm outside provider");
  return c;
}
