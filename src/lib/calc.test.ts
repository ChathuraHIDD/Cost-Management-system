import { describe, expect, it } from "vitest";
import { computeTotals, marginOption, parseKw, round2, sellingPriceFor, type Sheet } from "./calc";

const baseCustomer = {
  customerName: "Test",
  address: "",
  mobile: "",
  inverter: "",
  systemSize: "",
  systemSizeKw: null,
  panelSize: "",
  noOfPanels: null,
  monthlyBill: null,
  rate: 19,
  factor: 110,
};

const item = (unitPrice: number, qty: number, vat = false) => ({
  key: Math.random().toString(),
  code: "X",
  description: "X",
  detail: "",
  supplier: "",
  unit: "Nos",
  unitPrice,
  qty,
  vat,
});

describe("margin calculator (matches office spreadsheet)", () => {
  it("930,000 at 20/25/30%", () => {
    expect(marginOption(930000, 20)).toMatchObject({ sellingPrice: 1162500, profit: 232500 });
    expect(marginOption(930000, 25)).toMatchObject({ sellingPrice: 1240000, profit: 310000 });
    const o30 = marginOption(930000, 30);
    expect(Math.round(o30.sellingPrice)).toBe(1328571);
    expect(Math.round(o30.profit)).toBe(398571);
  });
  it("rejects invalid margins", () => {
    expect(sellingPriceFor(1000, 100)).toBe(0);
    expect(sellingPriceFor(1000, -1)).toBe(0);
    expect(sellingPriceFor(1000, NaN)).toBe(0);
    expect(sellingPriceFor(1000, 0)).toBe(1000);
  });
  it("markup is profit / cost", () => {
    expect(marginOption(1000, 20).markupPct).toBe(25);
  });
});

describe("sheet totals", () => {
  it("adds materials, line VAT, charges, margin and final VAT", () => {
    const sheet: Sheet = {
      customer: { ...baseCustomer, systemSizeKw: 5 },
      items: [item(813559, 1), item(508, 160, true), item(33.898, 10)],
      charges: [
        { key: "a", code: "INST", label: "Installation", amount: 70000 },
        { key: "b", code: "TRASP", label: "Transport", amount: 10000 },
      ],
      marginPct: 20,
      vatRate: 18,
      vatOnFinal: true,
    notes: "",
    };
    const t = computeTotals(sheet);
    expect(t.materialExVat).toBe(round2(813559 + 81280 + 338.98));
    expect(t.materialVat).toBe(14630.4);
    expect(t.materialIncVat).toBe(round2(t.materialExVat + 14630.4));
    expect(t.additionalCharges).toBe(80000);
    expect(t.totalCost).toBe(round2(t.materialIncVat + 80000));
    expect(t.sellingPrice).toBe(round2(t.totalCost / 0.8));
    expect(t.profit).toBe(round2(t.sellingPrice - t.totalCost));
    expect(t.finalVat).toBe(round2(t.sellingPrice * 0.18));
    expect(t.grandTotal).toBe(round2(t.sellingPrice + t.finalVat));
    expect(t.monthlyUnits).toBe(550);
    expect(t.monthlySaving).toBe(10450);
    expect(t.paybackYears).toBe(round2(t.grandTotal / (10450 * 12)));
  });

  it("no floating point drift on many small lines", () => {
    const sheet: Sheet = {
      customer: baseCustomer,
      items: Array.from({ length: 1000 }, () => item(0.1, 1)),
      charges: [],
      marginPct: 0,
      vatRate: 18,
      vatOnFinal: false,
      notes: "",
    };
    expect(computeTotals(sheet).totalCost).toBe(100);
  });

  it("empty sheet is all zero and payback is null", () => {
    const t = computeTotals({ customer: baseCustomer, items: [], charges: [], marginPct: 25, vatRate: 18, vatOnFinal: true, notes: "" });
    expect(t.totalCost).toBe(0);
    expect(t.grandTotal).toBe(0);
    expect(t.paybackYears).toBeNull();
  });
});

describe("parseKw", () => {
  it("reads kW from free text", () => {
    expect(parseKw("5kW + 5kWH")).toBe(5);
    expect(parseKw("10.5 kw")).toBe(10.5);
    expect(parseKw("16kWh")).toBeNull();
    expect(parseKw("8")).toBe(8);
  });
});
