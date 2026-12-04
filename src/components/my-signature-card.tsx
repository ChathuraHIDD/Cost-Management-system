"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { PenLine } from "lucide-react";
import { api } from "@/lib/client/api";
import { useToast } from "@/components/providers/toast";
import { useConfirm } from "@/components/providers/confirm";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SignaturePad, SignatureUpload, useSavedSignature } from "@/components/signature-pad";
import { cn } from "@/lib/format";

/** Account page: the signature reused when sending for approval or approving. */
export function MySignatureCard() {
  const toast = useToast();
  const confirm = useConfirm();
  const { saved, loaded, mutate } = useSavedSignature();
  const [editing, setEditing] = useState<"draw" | "upload" | null>(null);
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!value) return toast.error("Sign or upload an image first.");
    setBusy(true);
    try {
      await api("/api/account/signature", { method: "PUT", body: { signatureData: value } });
      await mutate({ signatureData: value }, { revalidate: false });
      setEditing(null);
      toast.success("Signature saved", "It will be offered whenever you sign.");
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  };

  const remove = async () => {
    const r = await confirm({ title: "Remove your saved signature?", message: "Documents you already signed are not affected.", confirmText: "Remove", tone: "danger" });
    if (!r.ok) return;
    try {
      await api("/api/account/signature", { method: "DELETE" });
      await mutate({ signatureData: null }, { revalidate: false });
      toast.success("Signature removed");
    } catch (e) { toast.error(e); }
  };

  const start = (m: "draw" | "upload") => { setValue(null); setEditing(m); };

  return (
    <Card>
      <CardHeader icon={<PenLine className="h-4 w-4" />} title="My signature" subtitle="Used on cost reports when you send for approval or approve" />
      <div className="p-5">
        {!editing ? (
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex h-24 w-64 items-center justify-center rounded-xl border border-line bg-white">
              {saved ? <img src={saved} alt="Your saved signature" className="max-h-20 max-w-[90%] object-contain" /> : <span className="text-sm text-gray-400">{loaded ? "No saved signature" : "Loading…"}</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => start("draw")}>{saved ? "Sign again" : "Sign now"}</Button>
              <Button variant="outline" onClick={() => start("upload")}>Upload image</Button>
              {saved && <Button variant="ghost" className="text-danger" onClick={remove}>Remove</Button>}
            </div>
          </div>
        ) : (
          <div className="max-w-lg">
            <div className="mb-2 inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
              {(["draw", "upload"] as const).map((m) => (
                <button key={m} type="button" onClick={() => start(m)} className={cn("rounded-md px-3 py-1.5 text-xs font-semibold", editing === m ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}>
                  {m === "draw" ? "Sign now" : "Upload image"}
                </button>
              ))}
            </div>
            {editing === "draw" ? <SignaturePad onChange={setValue} /> : <SignatureUpload value={value} onChange={setValue} />}
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button onClick={save} loading={busy} disabled={!value}>Save signature</Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
