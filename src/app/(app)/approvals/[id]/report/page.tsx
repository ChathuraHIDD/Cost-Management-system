"use client";
import { use } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import type { Sheet } from "@/lib/calc";
import { useSettings } from "@/components/providers/settings";
import { ErrorBlock, LoadingBlock } from "@/components/ui/card";
import { ReportView } from "@/components/report-document";

type Res = {
  approval: {
    revision: number; status: string; submittedAt: string; decidedAt: string | null; decisionRemarks: string; signatoryName: string | null;
    signatoryTitle: string | null; signatureData: string | null; engineerSignature?: string | null; sheet: Sheet; project: { refNo: string; owner: { fullName: string } };
  };
};

export default function ApprovalReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { settings, loaded } = useSettings();
  const { data, error } = useSWR<Res>(`/api/approvals/${id}`, fetcher);
  if (error) return <ErrorBlock error={error} />;
  if (!data || !loaded) return <LoadingBlock />;
  const a = data.approval;
  return (
    <ReportView
      sheet={a.sheet}
      settings={settings}
      meta={{
        refNo: a.project.refNo, status: a.status === "WITHDRAWN" ? "DRAFT" : a.status, revision: a.revision, preparedBy: a.project.owner.fullName, preparedAt: a.submittedAt, preparedSignature: a.engineerSignature,
        approval: { signatoryName: a.signatoryName, signatoryTitle: a.signatoryTitle, signatureData: a.signatureData, decidedAt: a.decidedAt, remarks: a.decisionRemarks },
      }}
    />
  );
}
