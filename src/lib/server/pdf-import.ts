import "server-only";
import { getDocumentProxy } from "unpdf";
import { normCode } from "@/lib/default-kits";

export type CatalogRef = { id: string; code: string; description: string; detail: string; priceExclVat: number };

export type ImportRow = {
  line: number;
  text: string;
  /** code as printed in the PDF (may be empty) */
  code: string;
  description: string;
  price: number | null;
  /** matched product (exact code), or suggested by description */
  productId: string | null;
  match: "code" | "suggested" | null;
  /** second price on the line looked like price + 18% VAT */
  vatPair: boolean;
};

const NUM_CELL = /^(?:rs\.?|lkr|\$)?\s*-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^(?:rs\.?|lkr|\$)?\s*-?\d+(?:\.\d+)?$/i;
const SKIP = /^(sub\s*-?\s*total|total|grand total|vat|nbt|sscl|discount|balance|amount|page \d+|net total)\b/i;

const toNum = (s: string) => Number(s.replace(/rs\.?|lkr|\$|,|\s/gi, ""));
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9.]+/).filter((w) => w.length >= 2));

type Cell = { x: number; text: string };

/** Rebuilds text lines (and the column cells within them) from a PDF's positioned text runs. */
async function readLines(data: Uint8Array): Promise<{ lines: Cell[][]; pages: number }> {
  const pdf = await getDocumentProxy(data);
  const out: Cell[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    type Run = { x: number; y: number; w: number; s: string };
    const runs: Run[] = [];
    for (const it of content.items as { str?: string; transform?: number[]; width?: number }[]) {
      if (!it.str || !it.str.trim() || !it.transform) continue;
      runs.push({ x: it.transform[4], y: it.transform[5], w: it.width ?? 0, s: it.str });
    }
    runs.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: Run[][] = [];
    for (const r of runs) {
      const row = rows[rows.length - 1];
      if (row && Math.abs(row[0].y - r.y) <= 3) row.push(r);
      else rows.push([r]);
    }
    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      const cells: Cell[] = [];
      let end = -Infinity;
      for (const r of row) {
        const last = cells[cells.length - 1];
        // runs closer than a few points belong to the same cell
        if (last && r.x - end < 6) last.text += (r.x - end > 1.5 ? " " : "") + r.s;
        else cells.push({ x: r.x, text: r.s });
        end = Math.max(end, r.x + r.w);
      }
      const clean = cells.map((c) => ({ x: c.x, text: c.text.replace(/\s+/g, " ").trim() })).filter((c) => c.text);
      if (clean.length) out.push(clean);
    }
    page.cleanup();
  }
  const pages = pdf.numPages;
  await pdf.cleanup();
  return { lines: out, pages };
}

/** Picks the unit price from the numbers on a line (handles Qty × Rate = Amount and Excl/Incl VAT pairs). */
function pickPrice(nums: number[], vatRate: number): { price: number | null; vatPair: boolean } {
  const n = nums.filter((v) => Number.isFinite(v) && v > 0);
  if (!n.length) return { price: null, vatPair: false };
  if (n.length >= 3) {
    for (let k = n.length - 1; k >= 2; k--) {
      const [q, r, a] = [n[k - 2], n[k - 1], n[k]];
      if (Math.abs(q * r - a) <= Math.max(1, a * 0.01)) return { price: r, vatPair: false };
    }
  }
  if (n.length >= 2) {
    const [a, b] = n.slice(-2);
    if (Math.abs(a * (1 + vatRate / 100) - b) <= Math.max(1, b * 0.01)) return { price: a, vatPair: true };
  }
  return { price: n[n.length - 1], vatPair: false };
}

export async function parsePriceList(data: Uint8Array, catalog: CatalogRef[], vatRate: number): Promise<{ rows: ImportRow[]; pages: number; lines: number }> {
  const { lines, pages } = await readLines(data);
  const byCode = new Map(catalog.map((p) => [normCode(p.code), p]));
  const vocab = catalog.map((p) => ({ p, w: words(`${p.description} ${p.detail}`) }));
  const rows: ImportRow[] = [];

  lines.forEach((cells, idx) => {
    const text = cells.map((c) => c.text).join("  ");
    // numbers are read from the end of the line: [qty] [unit price] [amount]
    const tokens = cells.flatMap((c) => c.text.split(/\s+/)).filter(Boolean);
    const nums: number[] = [];
    let end = tokens.length;
    while (end > 0) {
      const t = tokens[end - 1];
      if (/^(rs\.?|lkr|\$)$/i.test(t)) { end--; continue; }
      if (!NUM_CELL.test(t)) break;
      nums.unshift(toNum(t));
      end--;
    }
    const headTokens = tokens.slice(0, end);
    if (!nums.length || !headTokens.length) return;
    const head = headTokens.join(" ");
    if (SKIP.test(head.trim()) || !/[a-z]/i.test(head)) return;

    // exact code: any token or adjacent token pair on the line that is a known product code
    let product: CatalogRef | undefined;
    let code = "";
    for (let i = 0; i < tokens.length && !product; i++) {
      const pair = tokens[i + 1] !== undefined ? [`${tokens[i]} ${tokens[i + 1]}`] : [];
      for (const cand of [tokens[i], ...pair]) {
        const hit = byCode.get(normCode(cand.replace(/[,;:]+$/, "")));
        if (hit) { product = hit; code = cand; break; }
      }
    }
    if (!product && /^[A-Z0-9][A-Z0-9.\-/']{2,29}$/.test(headTokens[0]) && /\d/.test(headTokens[0]) && headTokens.length > 1) code = headTokens[0];

    let description = head;
    if (code && description.startsWith(code)) description = description.slice(code.length);
    description = description.replace(/^[\s\-–:|.]+|[\s\-–:|]+$/g, "");

    const { price, vatPair } = pickPrice(nums, vatRate);
    if (price === null) return;

    let match: ImportRow["match"] = product ? "code" : null;
    if (!product && description.length >= 4) {
      // suggest the catalogue product whose words overlap most with this description
      const w = words(description);
      let best: { p: CatalogRef; s: number } | null = null;
      for (const v of vocab) {
        let common = 0;
        for (const t of w) if (v.w.has(t)) common++;
        const s = common / Math.max(w.size, v.w.size, 1);
        if (!best || s > best.s) best = { p: v.p, s };
      }
      if (best && best.s >= 0.6) { product = best.p; match = "suggested"; }
    }

    rows.push({
      line: idx + 1,
      text,
      code,
      description: description || head,
      price: Math.round(price * 100) / 100,
      productId: product?.id ?? null,
      match,
      vatPair,
    });
  });

  return { rows: rows.slice(0, 1500), pages, lines: lines.length };
}
