"use client";
import { use } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import type { Sheet } from "@/lib/calc";
import { useSettings } from "@/components/providers/settings";
import { ErrorBlock, LoadingBlock } from "@/components/ui/card";
import { ReportView } from "@/components/report-document";

type ProjectRes = { project: { refNo: string; status: string; owner: { fullName: string }; createdAt: string; updatedAt: string; submittedAt: string | null }; sheet: Sheet };
type ApprovalRes = {
  approval: {
    revision: number; status: string; submittedAt: string; decidedAt: string | null; decisionRemarks: string; signatoryName: string | null;
    signatoryTitle: string | null; signatureData: string | null; engineerSignature?: string | null; sheet: Sheet | null; project: { refNo: string; owner: { fullName: string } };
  };
};

export default function ProjectReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const approvalId = useSearchParams().get("approval");
  const { settings, loaded } = useSettings();
  const p = useSWR<ProjectRes>(!approvalId ? `/api/projects/${id}` : null, fetcher);
  const a = useSWR<ApprovalRes>(approvalId ? `/api/approvals/${approvalId}` : null, fetcher);

  const err = p.error || a.error;
  if (err) return <ErrorBlock error={err} />;
  if (!loaded) return <LoadingBlock />;

  if (approvalId) {
    if (!a.data) return <LoadingBlock />;
    const ap = a.data.approval;
    if (!ap.sheet) return <ErrorBlock error={new Error("This approval has no signed document yet.")} />;
    return (
      <ReportView
        sheet={ap.sheet}
        settings={settings}
        meta={{
          refNo: ap.project.refNo, status: ap.status, revision: ap.revision, preparedBy: ap.project.owner.fullName, preparedAt: ap.submittedAt, preparedSignature: ap.engineerSignature,
          approval: { signatoryName: ap.signatoryName, signatoryTitle: ap.signatoryTitle, signatureData: ap.signatureData, decidedAt: ap.decidedAt, remarks: ap.decisionRemarks },
        }}
      />
    );
  }
  if (!p.data) return <LoadingBlock />;
  const pr = p.data.project;
  // The working sheet is never presented as approved: approved documents come from the signed approval record.
  const status = pr.status === "APPROVED" ? "DRAFT" : pr.status;
  return <ReportView sheet={p.data.sheet} settings={settings} meta={{ refNo: pr.refNo, status, preparedBy: pr.owner.fullName, preparedAt: pr.submittedAt ?? pr.updatedAt }} />;
}
