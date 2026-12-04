/**
 * Cost-sheet calculation engine.
 *
 * Shared by the browser (live totals) and the server (cached totals, approvals),
 * so both always agree. All money is held in LKR. To avoid floating-point drift,
 * every line and aggregate is rounded to whole cents before being summed.
 *
 * Pricing model (matches the office "Energy Costing Calculator" sheet):
 *   Selling price = Total cost / (1 − GP margin)
 *   Profit        = Selling price − Total cost
 *   e.g. 930,000 @ 20% → 1,162,500 (profit 232,500)
 */

export type SheetItem = {
  key: string;
  productId?: string | null;
  code: string;
  description: string;
  detail: string;
  supplier: string;
  unit: string;
  unitPrice: number; // LKR, excluding VAT
  qty: number;
  vat: boolean; // add VAT on this line
};

export type SheetCharge = {
  key: string;
  code: string;
  label: string;
  amount: number; // LKR
};

export type SheetCustomer = {
  customerName: string;
  address: string;
  mobile: string;
  inverter: string;
  systemSize: string;
  systemSizeKw: number | null;
  panelSize: string;
  noOfPanels: number | null;
  monthlyBill: number | null;
  rate: number; // LKR earned/saved per unit (kWh)
  factor: number; // monthly units generated per kW
};

export type Sheet = {
  customer: SheetCustomer;
  items: SheetItem[];
  charges: SheetCharge[];
  marginPct: number;
  vatRate: number;
  vatOnFinal: boolean;
  notes: string;
};

export type SheetTotals = {
  itemCount: number;
  materialExVat: number;
  materialVat: number;
  materialIncVat: number;
  additionalCharges: number;
  totalCost: number;
  marginPct: number;
  sellingPrice: number;
  profit: number;
  markupPct: number;
  finalVat: number;
  grandTotal: number;
  monthlyUnits: number | null;
  monthlySaving: number | null;
  annualSaving: number | null;
  paybackYears: number | null;
};

export const MAX_MARGIN = 95;

/** Round to 2 decimal places (cents), safe for values like 1.005. */
export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const cents = (n: number) => Math.round(round2(n) * 100);
const fromCents = (c: number) => c / 100;

export function lineAmount(item: Pick<SheetItem, "unitPrice" | "qty">): number {
  return round2((item.unitPrice || 0) * (item.qty || 0));
}

export function lineVat(item: Pick<SheetItem, "unitPrice" | "qty" | "vat">, vatRate: number): number {
  return item.vat ? round2(lineAmount(item) * (vatRate / 100)) : 0;
}

export function isValidMargin(m: number): boolean {
  return Number.isFinite(m) && m >= 0 && m <= MAX_MARGIN;
}

/** Selling price for a given cost and gross-profit margin (%). */
export function sellingPriceFor(cost: number, marginPct: number): number {
  if (!isValidMargin(marginPct)) return 0;
  return round2(cost / (1 - marginPct / 100));
}

export function marginOption(cost: number, marginPct: number) {
  const sellingPrice = sellingPriceFor(cost, marginPct);
  const profit = round2(sellingPrice - cost);
  return {
    marginPct,
    sellingPrice,
    profit,
    markupPct: cost > 0 ? round2((profit / cost) * 100) : 0,
  };
}

export function computeTotals(sheet: Sheet): SheetTotals {
  const vatRate = Number.isFinite(sheet.vatRate) ? sheet.vatRate : 0;

  let exC = 0;
  let vatC = 0;
  for (const it of sheet.items) {
    exC += cents(lineAmount(it));
    vatC += cents(lineVat(it, vatRate));
  }
  let chC = 0;
  for (const c of sheet.charges) chC += cents(round2(c.amount || 0));

  const materialExVat = fromCents(exC);
  const materialVat = fromCents(vatC);
  const materialIncVat = fromCents(exC + vatC);
  const additionalCharges = fromCents(chC);
  const totalCost = fromCents(exC + vatC + chC);

  const opt = marginOption(totalCost, sheet.marginPct);
  const finalVat = sheet.vatOnFinal ? round2(opt.sellingPrice * (vatRate / 100)) : 0;
  const grandTotal = fromCents(cents(opt.sellingPrice) + cents(finalVat));

  const c = sheet.customer;
  const kw = c.systemSizeKw ?? null;
  const monthlyUnits = kw && kw > 0 && c.factor > 0 ? round2(kw * c.factor) : null;
  const monthlySaving = monthlyUnits !== null && c.rate > 0 ? round2(monthlyUnits * c.rate) : null;
  const annualSaving = monthlySaving !== null ? round2(monthlySaving * 12) : null;
  const paybackYears =
    annualSaving && annualSaving > 0 && grandTotal > 0 ? round2(grandTotal / annualSaving) : null;

  return {
    itemCount: sheet.items.length,
    materialExVat,
    materialVat,
    materialIncVat,
    additionalCharges,
    totalCost,
    marginPct: sheet.marginPct,
    sellingPrice: opt.sellingPrice,
    profit: opt.profit,
    markupPct: opt.markupPct,
    finalVat,
    grandTotal,
    monthlyUnits,
    monthlySaving,
    annualSaving,
    paybackYears,
  };
}

/** Try to read a kW figure from free text such as "5kW + 5kWh" → 5. */
export function parseKw(text: string): number | null {
  const m = /(\d+(?:\.\d+)?)\s*k\s*w(?!\s*h)/i.exec(text || "");
  if (m) return Number(m[1]);
  const n = Number(String(text || "").trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

let keyCounter = 0;
export function newKey(prefix = "k"): string {
  keyCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${keyCounter.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
