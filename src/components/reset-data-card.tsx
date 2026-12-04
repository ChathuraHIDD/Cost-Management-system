"use client";
import { useState } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { api } from "@/lib/client/api";
import { useToast } from "@/components/providers/toast";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";

/** Admin: wipe test data before going live. User accounts and settings are kept. */
export function ResetDataCard() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [password, setPassword] = useState("");
  const [resetProducts, setResetProducts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const start = () => { setText(""); setPassword(""); setResetProducts(false); setErr(null); setOpen(true); };

  const run = async () => {
    setErr(null);
    setBusy(true);
    try {
      const r = await api<{ projects: number; approvals: number; products: number }>("/api/admin/reset", { body: { confirmText: text.trim(), password, resetProducts } });
      toast.success("System data reset", `${r.projects} projects and ${r.approvals} approvals removed${resetProducts ? `; ${r.products} original products restored` : ""}.`);
      window.location.href = "/dashboard";
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Reset failed");
      setBusy(false);
    }
  };

  return (
    <Card className="border-danger/40">
      <CardHeader icon={<AlertTriangle className="h-4 w-4 text-danger" />} title="Reset system data" subtitle="Start fresh before going live. User accounts are kept." />
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <p className="max-w-2xl text-sm text-muted">
          Deletes every project, approval request, signed document, notification and the audit log. Project numbers start again from 0001.
          User accounts, passwords, saved signatures and these settings are not touched.
        </p>
        <Button variant="danger" onClick={start}><RotateCcw className="h-4 w-4" /> Reset system data</Button>
      </div>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        dismissable={!busy}
        title="Reset all system data?"
        subtitle="This cannot be undone."
        footer={<><Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button variant="danger" onClick={run} loading={busy} disabled={text.trim() !== "RESET" || !password}>Delete data</Button></>}
      >
        <div className="space-y-4">
          {err && <div className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{err}</div>}
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>All projects, cost sheets and approval requests (including signed documents)</li>
            <li>All notifications and the audit log</li>
            <li>User accounts and settings are <b>kept</b></li>
          </ul>
          <Checkbox
            checked={resetProducts}
            onChange={setResetProducts}
            label={<span className="text-sm">Also restore the product list and system lists (5 kW, 10 kW) to the original versions. Price changes, added products and their history are removed.</span>}
          />
          <Field label="Type RESET to confirm" required>
            <Input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" className="font-mono" data-autofocus />
          </Field>
          <Field label="Your password" required>
            <Input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </Card>
  );
}
