"use client";
import { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { Checkbox } from "@/components/ui/input";

const STORE = "bl.signature";

/** Draw-to-sign canvas. Emits a trimmed PNG data URL (or null when empty). */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);
  const [remember, setRemember] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const current = useRef<string | null>(null);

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
    ctx.strokeStyle = "#0f1a4a";
    ctx.lineWidth = 2.2;
    setSaved(localStorage.getItem(STORE));
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const exportPng = (): string | null => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const { width, height } = c;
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
    const scale = Math.min(1, 600 / (maxX - minX));
    out.width = Math.round((maxX - minX) * scale);
    out.height = Math.round((maxY - minY) * scale);
    out.getContext("2d")!.drawImage(c, minX, minY, maxX - minX, maxY - minY, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  };

  const finish = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    const url = exportPng();
    current.current = url;
    onChange(url);
    if (url && remember) localStorage.setItem(STORE, url);
  };

  const clear = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
    current.current = null;
    onChange(null);
  };

  const useSaved = () => {
    if (!saved) return;
    const img = new Image();
    img.onload = () => {
      clear();
      const c = canvas.current!;
      const r = c.getBoundingClientRect();
      const ctx = c.getContext("2d")!;
      const scale = Math.min((r.width - 20) / img.width, (r.height - 20) / img.height, 1);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (r.width - w) / 2, (r.height - h) / 2, w, h);
      setEmpty(false);
      current.current = saved;
      onChange(saved);
    };
    img.src = saved;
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
            ctx.fillStyle = "#0f1a4a";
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
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <Checkbox checked={remember} onChange={(v) => { setRemember(v); if (v && current.current) { localStorage.setItem(STORE, current.current); setSaved(current.current); } }} label={<span className="text-xs text-muted">Remember signature on this device</span>} />
        <div className="flex gap-3">
          {saved && <button type="button" onClick={useSaved} className="text-xs font-semibold text-brand hover:underline">Use saved signature</button>}
          <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg"><Eraser className="h-3.5 w-3.5" /> Clear</button>
        </div>
      </div>
    </div>
  );
}
