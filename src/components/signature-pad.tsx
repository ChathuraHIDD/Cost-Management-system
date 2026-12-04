"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { Eraser, ImageUp, PenLine, BadgeCheck } from "lucide-react";
import { fetcher } from "@/lib/client/api";
import { cn } from "@/lib/format";
import { Checkbox } from "@/components/ui/input";

const INK = "#0f1a4a";

/** Trims transparent edges and scales down to at most 600px wide. Returns a PNG data URL or null if empty. */
function trimToPng(src: HTMLCanvasElement): string | null {
  const ctx = src.getContext("2d")!;
  const { width, height } = src;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = 12;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(width, maxX + pad); maxY = Math.min(height, maxY + pad);
  const out = document.createElement("canvas");
  const scale = Math.min(1, 600 / (maxX - minX), 240 / (maxY - minY));
  out.width = Math.max(1, Math.round((maxX - minX) * scale));
  out.height = Math.max(1, Math.round((maxY - minY) * scale));
  out.getContext("2d")!.drawImage(src, minX, minY, maxX - minX, maxY - minY, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

/** Turns a photo/scan of a signature into a clean transparent PNG (paper background removed). */
export async function imageFileToSignature(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error("Please choose a PNG or JPG image.");
  if (file.size > 8 * 1024 * 1024) throw new Error("The image is larger than 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("This image could not be read."));
      i.src = url;
    });
    const scale = Math.min(1, 1200 / img.width, 600 / img.height);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (lum > 200) px[i + 3] = 0; // paper → transparent
      else if (lum > 150) px[i + 3] = Math.round(px[i + 3] * ((200 - lum) / 50)); // soften edges
    }
    ctx.putImageData(d, 0, 0);
    const out = trimToPng(c);
    if (!out) throw new Error("No signature was found in this image. Use dark ink on white paper.");
    if (out.length > 390_000) throw new Error("The signature image is too detailed. Try a smaller or cleaner image.");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Draw-to-sign canvas. Emits a trimmed PNG data URL (or null when cleared). */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = canvas.current!;
    const ratio = Math.max(window.devicePixelRatio || 1, 2);
    const rect = c.getBoundingClientRect();
    c.width = rect.width * ratio;
    c.height = rect.height * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const finish = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    onChange(trimToPng(canvas.current!));
  };

  const clear = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
    onChange(null);
  };

  return (
    <div>
      <div className="relative rounded-xl border-2 border-dashed border-line-strong bg-white">
        <canvas
          ref={canvas}
          className="h-40 w-full touch-none cursor-crosshair rounded-xl"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            last.current = pos(e);
            const ctx = canvas.current!.getContext("2d")!;
            ctx.beginPath();
            ctx.arc(last.current.x, last.current.y, 1.1, 0, Math.PI * 2);
            ctx.fillStyle = INK;
            ctx.fill();
            setEmpty(false);
          }}
          onPointerMove={(e) => {
            if (!drawing.current || !last.current) return;
            const p = pos(e);
            const ctx = canvas.current!.getContext("2d")!;
            ctx.beginPath();
            ctx.moveTo(last.current.x, last.current.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            last.current = p;
          }}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerLeave={finish}
        />
        {empty && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-gray-400">Sign here</div>}
        <div className="pointer-events-none absolute bottom-8 left-6 right-6 border-b border-gray-300" />
      </div>
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg"><Eraser className="h-3.5 w-3.5" /> Clear</button>
      </div>
    </div>
  );
}

/** Image picker for an existing signature (photo or scan). */
export function SignatureUpload({ value, onChange }: { value: string | null; onChange: (dataUrl: string | null) => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <label className="flex h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong bg-white text-sm text-gray-500 hover:border-brand">
        {value ? (
          <img src={value} alt="Uploaded signature" className="max-h-32 max-w-[90%] object-contain" />
        ) : (
          <>
            <ImageUp className="h-6 w-6" />
            <span>{busy ? "Reading image…" : "Choose a PNG or JPG of your signature"}</span>
            <span className="text-xs text-gray-400">Dark ink on white paper works best; the background is removed automatically.</span>
          </>
        )}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setErr(null);
            setBusy(true);
            try { onChange(await imageFileToSignature(f)); } catch (x) { setErr(x instanceof Error ? x.message : "Could not read the image."); } finally { setBusy(false); }
          }}
        />
      </label>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-danger">{err}</span>
        {value && <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 font-semibold text-muted hover:text-fg"><Eraser className="h-3.5 w-3.5" /> Remove</button>}
      </div>
    </div>
  );
}

export function useSavedSignature() {
  const { data, mutate } = useSWR<{ signatureData: string | null }>("/api/account/signature", fetcher, { revalidateOnFocus: false });
  return { saved: data?.signatureData ?? null, loaded: !!data, mutate };
}

type Mode = "saved" | "draw" | "upload";

/**
 * Signature field used when sending for approval and when approving:
 * use the saved signature, sign now, or upload an image — and optionally save it for next time.
 */
export function SignatureInput({ onChange, save, onSaveChange }: { onChange: (dataUrl: string | null) => void; save: boolean; onSaveChange: (v: boolean) => void }) {
  const { saved, loaded } = useSavedSignature();
  const [mode, setMode] = useState<Mode | null>(null);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<string | null>(null);
  const current: Mode = mode ?? (saved ? "saved" : "draw");

  // report the active signature whenever the choice changes
  useEffect(() => {
    if (!loaded) return;
    onChange(current === "saved" ? saved : current === "draw" ? drawn : uploaded);
  }, [loaded, current, saved, drawn, uploaded, onChange]);

  const tabs: { id: Mode; label: string; icon: React.ReactNode }[] = [
    ...(saved ? [{ id: "saved" as Mode, label: "My signature", icon: <BadgeCheck className="h-3.5 w-3.5" /> }] : []),
    { id: "draw", label: "Sign now", icon: <PenLine className="h-3.5 w-3.5" /> },
    { id: "upload", label: "Upload image", icon: <ImageUp className="h-3.5 w-3.5" /> },
  ];

  return (
    <div>
      <div className="mb-2 inline-flex rounded-lg border border-line bg-surface-2 p-0.5" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={current === t.id}
            onClick={() => { if (t.id === "draw") setDrawn(null); if (t.id === "saved") onSaveChange(false); setMode(t.id); }}
            className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold", current === t.id ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>
      {current === "saved" && saved && (
        <div className="flex h-40 items-center justify-center rounded-xl border-2 border-line bg-white">
          <img src={saved} alt="Saved signature" className="max-h-32 max-w-[90%] object-contain" />
        </div>
      )}
      {current === "draw" && <SignaturePad onChange={setDrawn} />}
      {current === "upload" && <SignatureUpload value={uploaded} onChange={setUploaded} />}
      {current !== "saved" && (
        <Checkbox
          className="mt-2"
          checked={save}
          onChange={onSaveChange}
          label={<span className="text-xs text-muted">{saved ? "Replace my saved signature with this one" : "Save as my signature for next time"}</span>}
        />
      )}
    </div>
  );
}
