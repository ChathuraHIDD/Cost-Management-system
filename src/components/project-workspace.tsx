"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowLeft, CheckCircle2, Clock, Copy, FileText, Printer, Save, Send, Trash2, Undo2, XCircle } from "lucide-react";
import { api, fetcher } from "@/lib/client/api";
import { fmtDate } from "@/lib/format";
import { computeTotals, type Sheet } from "@/lib/calc";
import { useProducts } from "@/lib/client/hooks";
import { useSettings } from "@/components/providers/settings";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { useDirtyGuard } from "@/components/providers/dirty";
import { useCurrency } from "@/components/providers/currency";
import { SheetEditor, emptySheet, validateSheet, type SheetErrors } from "@/components/sheet-editor";
import { Card, CardHeader, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Textarea } from "@/components/ui/input";
import { SignatureInput } from "@/components/signature-pad";

type ApprovalSummary = {
  id: string; revision: number; status: string; submittedAt: string; decidedAt: string | null; engineerNote: string;
  decisionRemarks: string; signatoryName: string | null; signatoryTitle: string | null; submittedTotal: number; approvedTotal: number | null;
  decidedBy: { fullName: string } | null;
};
type ProjectResponse = {
  project: { id: string; refNo: string; status: "DRAFT" | "PENDING" | "APPROVED" | "DECLINED"; owner: { fullName: string }; createdAt: string; updatedAt: string; submittedAt: string | null; decidedAt: string | null };
  sheet: Sheet;
  approvals: ApprovalSummary[];
};

export function ProjectWorkspace({ id }: { id?: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const { fmt } = useCurrency();
  const { settings, loaded: settingsLoaded } = useSettings();
  const { products } = useProducts();
  const { data, error, mutate } = useSWR<ProjectResponse>(id ? `/api/projects/${id}` : null, fetcher, { revalidateOnFocus: false });

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [saved, setSaved] = useState<string>("");
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();
  const [errors, setErrors] = useState<SheetErrors | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [note, setNote] = useState("");
  const [sig, setSig] = useState<string | null>(null);
  const [saveSig, setSaveSig] = useState(false);

  // initialise local working copy
  useEffect(() => {
    if (id && data && !sheet) {
      setSheet(data.sheet);
      setSaved(JSON.stringify(data.sheet));
      setUpdatedAt(data.project.updatedAt);
    }
  }, [id, data, sheet]);
  // keep the optimistic-concurrency token in step with every server refresh
  useEffect(() => {
    if (data) setUpdatedAt(data.project.updatedAt);
  }, [data]);
  useEffect(() => {
    if (!id && settingsLoaded && !sheet) {
      const s = emptySheet(settings);
      setSheet(s);
      setSaved(JSON.stringify(s));
    }
  }, [id, settingsLoaded, settings, sheet]);

  const dirty = !!sheet && JSON.stringify(sheet) !== saved;
  useDirtyGuard(`project-${id ?? "new"}`, dirty);
  const status = data?.project.status ?? "DRAFT";
  const readOnly = status === "PENDING" || status === "APPROVED";
  const totals = useMemo(() => (sheet ? computeTotals(sheet) : null), [sheet]);

  const onChange = (fn: (s: Sheet) => Sheet) => {
    setSheet((s) => (s ? fn(s) : s));
    if (errors) setErrors(null);
  };

  const save = async (silent = false): Promise<boolean> => {
    if (!sheet) return false;
    const v = validateSheet(sheet);
    if (v) {
      setErrors(v);
      toast.error("Please fix the highlighted fields before saving.", "Can't save yet");
      return false;
    }
    setBusy("save");
    try {
      if (!id) {
        const r = await api<{ project: { id: string; refNo: string } }>("/api/projects", { body: { sheet } });
        setSaved(JSON.stringify(sheet));
        toast.success("Project created", r.project.refNo);
        router.replace(`/projects/${r.project.id}`);
        return true;
      }
      const r = await api<{ project: { updatedAt: string; status: string } }>(`/api/projects/${id}`, { method: "PUT", body: { sheet, expectedUpdatedAt: updatedAt } });
      setSaved(JSON.stringify(sheet));
      setUpdatedAt(r.project.updatedAt);
      if (!silent) toast.success("Changes saved");
      if (r.project.status !== status) await mutate();
      return true;
    } catch (e) {
      toast.error(e, "Could not save");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const openSubmit = async () => {
    if (!sheet || !id) return;
    if (!sheet.items.length) return toast.error("Add at least one item before sending for approval.", "Nothing to approve");
    if (dirty && !(await save(true))) return;
    setNote("");
    setSaveSig(false);
    setSubmitOpen(true);
  };

  const submit = async () => {
    if (!sig) return toast.error("Please sign before sending for approval.", "Signature required");
    setBusy("submit");
    try {
      await api(`/api/projects/${id}/submit`, { body: { note, signatureData: sig, saveSignature: saveSig } });
      setSubmitOpen(false);
      toast.success("Sent for approval", "The Finance Director has been notified.");
      await mutate();
    } catch (e) {
      toast.error(e, "Could not send");
    } finally {
      setBusy(null);
    }
  };

  const withdraw = async () => {
    const r = await confirm({
      title: "Withdraw approval request?",
      message: "The request will be cancelled and the project returns to draft so you can edit it.",
      reason: "required",
      confirmText: "Withdraw",
      tone: "danger",
    });
    if (!r.ok) return;
    setBusy("withdraw");
    try {
      await api(`/api/projects/${id}/withdraw`, { body: { reason: r.reason } });
      toast.success("Request withdrawn");
      await mutate();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  const duplicate = async () => {
    const r = await confirm({ title: "Duplicate this project?", message: "A new draft with the same customer details, items and charges will be created." });
    if (!r.ok) return;
    setBusy("dup");
    try {
      const res = await api<{ project: { id: string; refNo: string } }>(`/api/projects/${id}/duplicate`, { body: {} });
      toast.success("Project duplicated", res.project.refNo);
      router.push(`/projects/${res.project.id}`);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const r = await confirm({
      title: "Delete this project?",
      message: <>This permanently deletes <b>{data?.project.refNo}</b> and its approval history. This cannot be undone.</>,
      reason: "required",
      confirmText: "Delete project",
      tone: "danger",
    });
    if (!r.ok) return;
    setBusy("delete");
    try {
      await api(`/api/projects/${id}`, { method: "DELETE", body: { reason: r.reason } });
      setSaved(JSON.stringify(sheet));
      toast.success("Project deleted");
      router.push("/projects");
    } catch (e) {
      toast.error(e);
      setBusy(null);
    }
  };

  const discard = async () => {
    const r = await confirm({ title: "Discard unsaved changes?", confirmText: "Discard", tone: "danger" });
    if (r.ok) { setSheet(JSON.parse(saved)); setErrors(null); }
  };

  if (error) return <ErrorBlock error={error} onRetry={() => mutate()} />;
  if (!sheet) return <LoadingBlock />;

  const latest = data?.approvals[0];
  const title = id ? sheet.customer.customerName || "Untitled project" : "New project";

  return (
    <div>
      <Link href="/projects" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Projects</Link>
      <PageHeader
        eyebrow={id ? data?.project.refNo : "Draft"}
        title={<span className="flex flex-wrap items-center gap-3">{title} {id && <StatusBadge status={status} />}</span>}
        subtitle={id ? `Prepared by ${data?.project.owner.fullName} · created ${fmtDate(data?.project.createdAt)}` : "Add customer details, products and charges, then choose your margin."}
        actions={
          <>
            {dirty && !readOnly && id && <Button variant="ghost" onClick={discard}><Undo2 className="h-4 w-4" /> Discard</Button>}
            {id && <Link href={`/projects/${id}/report`}><Button variant="outline"><Printer className="h-4 w-4" /> Report</Button></Link>}
            {id && <Button variant="outline" onClick={duplicate} loading={busy === "dup"}><Copy className="h-4 w-4" /> Duplicate</Button>}
            {id && (status === "DRAFT" || status === "DECLINED") && <Button variant="outline" className="text-danger" onClick={remove} loading={busy === "delete"}><Trash2 className="h-4 w-4" /></Button>}
            {!readOnly && <Button variant={id ? "outline" : "primary"} onClick={() => save()} loading={busy === "save"} disabled={!!id && !dirty}><Save className="h-4 w-4" /> {id ? (dirty ? "Save changes" : "Saved") : "Create project"}</Button>}
            {id && (status === "DRAFT" || status === "DECLINED") && <Button onClick={openSubmit} loading={busy === "submit"}><Send className="h-4 w-4" /> Send for approval</Button>}
            {status === "PENDING" && <Button variant="outline" onClick={withdraw} loading={busy === "withdraw"}><Undo2 className="h-4 w-4" /> Withdraw request</Button>}
          </>
        }
      />

      {status === "PENDING" && (
        <Banner tone="warning" icon={<Clock className="h-5 w-5" />} title="Awaiting Finance Director approval" body={`Sent ${fmtDate(data?.project.submittedAt, true)}. The cost sheet is locked while it is being reviewed.`} />
      )}
      {status === "APPROVED" && latest?.status === "APPROVED" && (
        <Banner
          tone="success"
          icon={<CheckCircle2 className="h-5 w-5" />}
          title={`Approved by ${latest.signatoryName ?? latest.decidedBy?.fullName ?? "Finance"} on ${fmtDate(latest.decidedAt)}`}
          body={<>Approved final price <b className="num">{fmt(latest.approvedTotal)}</b>{latest.decisionRemarks ? ` — “${latest.decisionRemarks}”` : ""}</>}
          action={<Link href={`/projects/${id}/report?approval=${latest.id}`}><Button size="sm" variant="success"><FileText className="h-4 w-4" /> Approved document</Button></Link>}
        />
      )}
      {status === "DECLINED" && latest?.status === "DECLINED" && (
        <Banner tone="danger" icon={<XCircle className="h-5 w-5" />} title={`Declined on ${fmtDate(latest.decidedAt)}`} body={<>Reason: “{latest.decisionRemarks}”. Update the cost sheet and send it again.</>} />
      )}

      <SheetEditor sheet={sheet} onChange={onChange} products={products} settings={settings} readOnly={readOnly} errors={errors} />

      {!!data?.approvals.length && (
        <Card className="mt-6">
          <CardHeader title="Approval timeline" subtitle="Every submission and decision for this project" />
          <ol className="divide-y divide-line">
            {data.approvals.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start gap-4 px-5 py-4 text-sm">
                <div className="w-16 shrink-0 font-mono text-xs font-semibold text-muted">Rev {a.revision}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><StatusBadge status={a.status} /><span className="text-xs text-muted">Submitted {fmtDate(a.submittedAt, true)}</span></div>
                  {a.engineerNote && <div className="mt-1.5 text-muted">Note: {a.engineerNote}</div>}
                  {a.decidedAt && a.status !== "WITHDRAWN" && (
                    <div className="mt-1.5">
                      {a.status === "APPROVED" ? "Approved" : "Declined"} by {a.signatoryName ?? a.decidedBy?.fullName} · {fmtDate(a.decidedAt, true)}
                      {a.decisionRemarks && <span className="text-muted"> — “{a.decisionRemarks}”</span>}
                    </div>
                  )}
                  {a.status === "WITHDRAWN" && <div className="mt-1.5 text-muted">{a.decisionRemarks}</div>}
                </div>
                <div className="num text-right">
                  <div className="text-xs text-muted">Submitted</div>
                  <div className="font-semibold">{fmt(a.submittedTotal)}</div>
                  {a.approvedTotal !== null && <><div className="mt-1 text-xs text-muted">Approved</div><div className="font-semibold text-success">{fmt(a.approvedTotal)}</div></>}
                </div>
                {a.status === "APPROVED" && (
                  <Link href={`/projects/${id}/report?approval=${a.id}`} className="self-center text-xs font-semibold text-brand hover:underline">View document</Link>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Send for approval?"
        subtitle="The Finance Director will review, adjust if needed, and approve or decline."
        size="lg"
        footer={<><Button variant="outline" onClick={() => setSubmitOpen(false)}>Cancel</Button><Button onClick={submit} loading={busy === "submit"} disabled={!sig}><Send className="h-4 w-4" /> Sign &amp; send</Button></>}
      >
        {totals && (
          <dl className="num mb-4 grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2 p-4 text-sm">
            <div><dt className="text-xs text-muted">Total cost</dt><dd className="font-semibold">{fmt(totals.totalCost)}</dd></div>
            <div><dt className="text-xs text-muted">Margin</dt><dd className="font-semibold">{sheet.marginPct}%</dd></div>
            <div><dt className="text-xs text-muted">Profit</dt><dd className="font-semibold text-success">{fmt(totals.profit)}</dd></div>
            <div><dt className="text-xs text-muted">Final price</dt><dd className="font-semibold">{fmt(totals.grandTotal)}</dd></div>
          </dl>
        )}
        <Field label="Note for the Finance Director (optional)">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} placeholder="Anything the approver should know…" />
        </Field>
        <Field label="Your signature" required className="mt-4" as="div">
          <span className="block">{submitOpen && <SignatureInput onChange={setSig} save={saveSig} onSaveChange={setSaveSig} />}</span>
        </Field>
        <p className="mt-3 text-xs text-muted">Your signature appears as “Prepared by” on the cost report. The cost sheet will be locked until a decision is made. You can withdraw the request at any time before then.</p>
      </Modal>
    </div>
  );
}

function Banner({ tone, icon, title, body, action }: { tone: "success" | "warning" | "danger"; icon: React.ReactNode; title: string; body?: React.ReactNode; action?: React.ReactNode }) {
  const cls = { success: "border-success/30 bg-success-soft text-success", warning: "border-warning/30 bg-warning-soft text-warning", danger: "border-danger/30 bg-danger-soft text-danger" }[tone];
  return (
    <div className={`mb-6 flex flex-wrap items-center gap-4 rounded-xl border px-5 py-4 ${cls}`}>
      {icon}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{title}</div>
        {body && <div className="mt-0.5 text-sm text-fg/80">{body}</div>}
      </div>
      {action}
    </div>
  );
}
