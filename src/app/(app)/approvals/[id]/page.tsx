"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";

import useSWR from "swr";
import { ArrowLeft, BadgeCheck, Lock, Printer, RotateCcw, Save, ThumbsDown } from "lucide-react";
import { api, fetcher } from "@/lib/client/api";
import { fmtDate } from "@/lib/format";
import { computeTotals, type Sheet } from "@/lib/calc";
import { useProducts } from "@/lib/client/hooks";
import { useSettings } from "@/components/providers/settings";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { useDirtyGuard } from "@/components/providers/dirty";
import { useCurrency } from "@/components/providers/currency";
import { SheetEditor, validateSheet, type SheetErrors } from "@/components/sheet-editor";
import { SignatureInput } from "@/components/signature-pad";
import { Card, CardHeader, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Textarea } from "@/components/ui/input";

type Approval = {
  id: string; revision: number; status: string; submittedAt: string; decidedAt: string | null; engineerNote: string;
  submittedSnapshot: Sheet; sheet: Sheet; financeNotes: string; decisionRemarks: string;
  signatoryName: string | null; signatoryTitle: string | null; signatureData: string | null; engineerSignature: string | null; submittedTotal: number; approvedTotal: number | null;
  project: { id: string; refNo: string; status: string; owner: { fullName: string; username: string } };
  submittedBy: { fullName: string }; decidedBy: { fullName: string } | null;
};

export default function ApprovalReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const confirm = useConfirm();
  const toast = useToast();
  const { fmt } = useCurrency();
  const { settings, loaded } = useSettings();
  const { products } = useProducts();
  const { data, error, mutate } = useSWR<{ approval: Approval }>(`/api/approvals/${id}`, fetcher, { revalidateOnFocus: false });

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState("");
  const [errors, setErrors] = useState<SheetErrors | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [sig, setSig] = useState<string | null>(null);
  const [saveSig, setSaveSig] = useState(false);
  const [signName, setSignName] = useState("");
  const [signTitle, setSignTitle] = useState("");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    if (data && !sheet) {
      setSheet(data.approval.sheet);
      setNotes(data.approval.financeNotes);
      setSaved(JSON.stringify([data.approval.sheet, data.approval.financeNotes]));
    }
  }, [data, sheet]);

  const a = data?.approval;
  const pending = a?.status === "PENDING";
  const dirty = !!sheet && JSON.stringify([sheet, notes]) !== saved;
  useDirtyGuard(`approval-${id}`, dirty && pending);
  const totals = useMemo(() => (sheet ? computeTotals(sheet) : null), [sheet]);
  const submittedTotals = useMemo(() => (a ? computeTotals(a.submittedSnapshot) : null), [a]);
  const changedFromSubmitted = !!a && !!sheet && JSON.stringify(sheet) !== JSON.stringify(a.submittedSnapshot);

  const onChange = (fn: (s: Sheet) => Sheet) => { setSheet((s) => (s ? fn(s) : s)); if (errors) setErrors(null); };

  const check = () => {
    const v = sheet ? validateSheet(sheet) : null;
    if (v) { setErrors(v); toast.error("Please fix the highlighted fields first.", "Check the cost sheet"); return false; }
    return true;
  };

  const saveDraft = async () => {
    if (!sheet || !check()) return;
    setBusy("save");
    try {
      await api(`/api/approvals/${id}`, { method: "PUT", body: { sheet, financeNotes: notes } });
      setSaved(JSON.stringify([sheet, notes]));
      toast.success("Changes saved", "Your edits are kept with this request. The engineer's version is unchanged.");
    } catch (e) { toast.error(e, "Could not save"); } finally { setBusy(null); }
  };

  const resetToSubmitted = async () => {
    if (!a) return;
    const r = await confirm({ title: "Reset to engineer's version?", message: "All of your changes to this cost sheet will be replaced by the version the engineer submitted.", confirmText: "Reset", tone: "danger" });
    if (r.ok) setSheet(a.submittedSnapshot);
  };

  const openApprove = () => {
    if (!sheet || !check()) return;
    if (!sheet.items.length) return toast.error("An approved project must contain at least one item.");
    setSig(null);
    setSaveSig(false);
    setSignName(settings.approval.signatoryName);
    setSignTitle(settings.approval.signatoryTitle);
    setRemarks("");
    setApproveOpen(true);
  };

  const approve = async () => {
    if (!sig) return toast.error("Please sign in the signature box.", "Signature required");
    if (signName.trim().length < 2) return toast.error("Enter the approver's name.");
    const r = await confirm({
      title: "Approve and sign this project?",
      message: <>The final price of <b>{fmt(totals?.grandTotal ?? 0)}</b> will be approved and the signed document sent to {a?.submittedBy.fullName}. This cannot be undone.</>,
      confirmText: "Approve & sign",
    });
    if (!r.ok) return;
    setBusy("approve");
    try {
      await api(`/api/approvals/${id}/decision`, { body: { decision: "APPROVE", sheet, financeNotes: notes, remarks, signatoryName: signName, signatoryTitle: signTitle, signatureData: sig, saveSignature: saveSig } });
      setSaved(JSON.stringify([sheet, notes]));
      setApproveOpen(false);
      toast.success("Project approved", "The engineer has been notified.");
      await mutate();
    } catch (e) { toast.error(e, "Approval failed"); } finally { setBusy(null); }
  };

  const decline = async () => {
    if (remarks.trim().length < 3) return toast.error("Please give the reason for declining (at least 3 characters).");
    const r = await confirm({ title: "Decline this request?", message: "The engineer will see your reason and can revise and resubmit.", confirmText: "Decline", tone: "danger" });
    if (!r.ok) return;
    setBusy("decline");
    try {
      await api(`/api/approvals/${id}/decision`, { body: { decision: "DECLINE", remarks, financeNotes: notes } });
      setSaved(JSON.stringify([sheet, notes]));
      setDeclineOpen(false);
      toast.success("Request declined", "The engineer has been notified.");
      await mutate();
    } catch (e) { toast.error(e, "Could not decline"); } finally { setBusy(null); }
  };

  if (error) return <ErrorBlock error={error} onRetry={() => mutate()} />;
  if (!a || !sheet || !loaded) return <LoadingBlock />;

  return (
    <div>
      <Link href="/approvals" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Approval requests</Link>
      <PageHeader
        eyebrow={`${a.project.refNo} · Revision ${a.revision}`}
        title={<span className="flex flex-wrap items-center gap-3">{sheet.customer.customerName} <StatusBadge status={a.status} /></span>}
        subtitle={`Submitted by ${a.submittedBy.fullName} on ${fmtDate(a.submittedAt, true)}`}
        actions={
          <>
            <Link href={`/approvals/${id}/report`}><Button variant="outline"><Printer className="h-4 w-4" /> Report</Button></Link>
            {pending && (
              <>
                {changedFromSubmitted && <Button variant="ghost" onClick={resetToSubmitted}><RotateCcw className="h-4 w-4" /> Reset</Button>}
                <Button variant="outline" onClick={saveDraft} loading={busy === "save"} disabled={!dirty}><Save className="h-4 w-4" /> Save changes</Button>
                <Button variant="outline" className="text-danger" onClick={() => { setRemarks(""); setDeclineOpen(true); }}><ThumbsDown className="h-4 w-4" /> Decline</Button>
                <Button onClick={openApprove}><BadgeCheck className="h-4 w-4" /> Approve & sign</Button>
              </>
            )}
          </>
        }
      />

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <div className="text-xs font-medium text-muted">Engineer submitted</div>
          <div className="num mt-1.5 text-xl font-semibold">{fmt(submittedTotals?.grandTotal ?? a.submittedTotal)}</div>
          <div className="mt-1 text-xs text-muted">Margin {a.submittedSnapshot.marginPct}% · cost {fmt(submittedTotals?.totalCost ?? 0)}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-medium text-muted">{pending ? "Your current figure" : "Approved figure"}</div>
          <div className="num mt-1.5 text-xl font-semibold">{a.status === "DECLINED" || a.status === "WITHDRAWN" ? "—" : fmt(totals?.grandTotal ?? 0)}</div>
          <div className="mt-1 text-xs text-muted">
            {changedFromSubmitted ? <span className="font-medium text-brand">Adjusted by finance · difference {fmt((totals?.grandTotal ?? 0) - (submittedTotals?.grandTotal ?? 0))}</span> : "No changes from the submitted version"}
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-medium text-muted">Engineer&apos;s note</div>
          <div className="mt-1.5 text-sm">{a.engineerNote || <span className="text-muted">No note</span>}</div>
          {a.engineerSignature && (
            <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
              <img src={a.engineerSignature} alt={`Signature of ${a.submittedBy.fullName}`} className="h-10 max-w-[160px] rounded border border-line bg-white object-contain p-0.5" />
              <span className="text-xs text-muted">Signed by {a.submittedBy.fullName}</span>
            </div>
          )}
        </Card>
      </div>

      {!pending && (
        <Card className="mb-6 p-5">
          <div className="flex flex-wrap items-center gap-6">
            {a.signatureData && <img src={a.signatureData} alt="Signature" className="h-16 rounded-lg border border-line bg-white p-1" />}
            <div className="text-sm">
              <div className="font-semibold">
                {a.status === "APPROVED" ? `Approved by ${a.signatoryName}` : a.status === "DECLINED" ? `Declined by ${a.decidedBy?.fullName ?? "Finance"}` : "Withdrawn by the engineer"}
                {a.decidedAt && <span className="font-normal text-muted"> · {fmtDate(a.decidedAt, true)}</span>}
              </div>
              {a.decisionRemarks && <div className="mt-1 text-muted">“{a.decisionRemarks}”</div>}
            </div>
            <div className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" /> Read-only</div>
          </div>
        </Card>
      )}

      <SheetEditor sheet={sheet} onChange={onChange} products={products} settings={settings} readOnly={!pending} errors={errors} />

      <Card className="mt-6">
        <CardHeader icon={<Lock className="h-4 w-4" />} title="Private finance notes" subtitle="Visible only to the Finance Director and administrators — never to engineers" />
        <div className="p-5">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!pending} maxLength={4000} rows={3} placeholder="Internal notes about this approval…" />
        </div>
      </Card>

      <Modal
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
        size="lg"
        title="Approve & sign"
        subtitle={`${a.project.refNo} · ${sheet.customer.customerName}`}
        footer={<><Button variant="outline" onClick={() => setApproveOpen(false)}>Cancel</Button><Button variant="success" onClick={approve} loading={busy === "approve"} disabled={!sig}><BadgeCheck className="h-4 w-4" /> Approve & sign</Button></>}
      >
        {totals && (
          <dl className="num mb-5 grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2 p-4 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-muted">Total cost</dt><dd className="font-semibold">{fmt(totals.totalCost)}</dd></div>
            <div><dt className="text-xs text-muted">Margin</dt><dd className="font-semibold">{sheet.marginPct}%</dd></div>
            <div><dt className="text-xs text-muted">Profit</dt><dd className="font-semibold text-success">{fmt(totals.profit)}</dd></div>
            <div><dt className="text-xs text-muted">Final price</dt><dd className="font-semibold">{fmt(totals.grandTotal)}</dd></div>
          </dl>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Approved by" required><Input value={signName} onChange={(e) => setSignName(e.target.value)} maxLength={80} /></Field>
          <Field label="Title"><Input value={signTitle} onChange={(e) => setSignTitle(e.target.value)} maxLength={80} /></Field>
        </div>
        <Field label="Signature" required className="mt-4" as="div"><span className="block">{approveOpen && <SignatureInput onChange={setSig} save={saveSig} onSaveChange={setSaveSig} />}</span></Field>
        <Field label="Remarks for the engineer (optional)" className="mt-4">
          <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} rows={2} />
        </Field>
      </Modal>

      <Modal
        open={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title="Decline request"
        subtitle="The engineer will see this reason and can revise the cost sheet."
        footer={<><Button variant="outline" onClick={() => setDeclineOpen(false)}>Cancel</Button><Button variant="danger" onClick={decline} loading={busy === "decline"}><ThumbsDown className="h-4 w-4" /> Decline</Button></>}
      >
        <Field label="Reason" required error={remarks && remarks.trim().length < 3 ? "At least 3 characters" : null}>
          <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} rows={4} placeholder="e.g. Margin too low for this system size — please revise to at least 25%." data-autofocus />
        </Field>
      </Modal>
    </div>
  );
}
