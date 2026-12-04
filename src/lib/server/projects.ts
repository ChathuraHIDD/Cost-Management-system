import type { Prisma, Project, ProjectItem, User } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { computeTotals, type Sheet, type SheetCharge } from "../calc";
import { sheetSchema } from "../validation";

type Tx = Prisma.TransactionClient;

export function projectToSheet(p: Project & { items: ProjectItem[] }): Sheet {
  return {
    customer: {
      customerName: p.customerName,
      address: p.address,
      mobile: p.mobile,
      inverter: p.inverter,
      systemSize: p.systemSize,
      systemSizeKw: p.systemSizeKw,
      panelSize: p.panelSize,
      noOfPanels: p.noOfPanels,
      monthlyBill: p.monthlyBill,
      rate: p.rate,
      factor: p.factor,
    },
    items: [...p.items]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((i) => ({
        key: i.id,
        productId: i.productId,
        code: i.code,
        description: i.description,
        detail: i.detail,
        supplier: i.supplier,
        unit: i.unit,
        unitPrice: i.unitPrice,
        qty: i.qty,
        vat: i.vat,
      })),
    charges: (Array.isArray(p.charges) ? (p.charges as unknown as SheetCharge[]) : []).map((c, idx) => ({
      key: c.key || `c${idx}`,
      code: c.code ?? "",
      label: c.label ?? "",
      amount: Number(c.amount) || 0,
    })),
    marginPct: p.marginPct,
    vatRate: p.vatRate,
    vatOnFinal: p.vatOnFinal,
    notes: p.notes,
  };
}

/** Validate and normalise an incoming sheet from the client. */
export function parseSheet(input: unknown): Sheet {
  const s = sheetSchema.parse(input);
  const keys = new Set<string>();
  for (const i of s.items) {
    if (keys.has(i.key)) throw new HttpError(400, "Duplicate line detected. Please refresh and try again.");
    keys.add(i.key);
  }
  return s as Sheet;
}

/** Replace a project's sheet contents (customer, lines, charges, pricing) and cache totals. */
export async function writeSheet(tx: Tx, projectId: string, sheet: Sheet) {
  const totals = computeTotals(sheet);
  const c = sheet.customer;
  await tx.projectItem.deleteMany({ where: { projectId } });
  if (sheet.items.length) {
    // ignore product links that no longer exist
    const ids = sheet.items.map((i) => i.productId).filter((x): x is string => !!x);
    const existing = ids.length
      ? new Set((await tx.product.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((p) => p.id))
      : new Set<string>();
    await tx.projectItem.createMany({
      data: sheet.items.map((i, idx) => ({
        projectId,
        productId: i.productId && existing.has(i.productId) ? i.productId : null,
        code: i.code,
        description: i.description,
        detail: i.detail,
        supplier: i.supplier,
        unit: i.unit,
        unitPrice: i.unitPrice,
        qty: i.qty,
        vat: i.vat,
        sortOrder: idx,
      })),
    });
  }
  return tx.project.update({
    where: { id: projectId },
    data: {
      customerName: c.customerName,
      address: c.address,
      mobile: c.mobile,
      inverter: c.inverter,
      systemSize: c.systemSize,
      systemSizeKw: c.systemSizeKw,
      panelSize: c.panelSize,
      noOfPanels: c.noOfPanels,
      monthlyBill: c.monthlyBill,
      rate: c.rate,
      factor: c.factor,
      marginPct: sheet.marginPct,
      vatRate: sheet.vatRate,
      vatOnFinal: sheet.vatOnFinal,
      notes: sheet.notes,
      charges: sheet.charges as unknown as Prisma.InputJsonValue,
      totalCost: totals.totalCost,
      sellingPrice: totals.grandTotal,
    },
  });
}

/** Loads a project the user may see. Engineers see only their own; admin sees all; finance never uses this. */
export async function loadProjectFor(user: User, id: string) {
  const p = await prisma.project.findUnique({
    where: { id },
    include: { items: true, owner: { select: { id: true, fullName: true, username: true } } },
  });
  if (!p) throw new HttpError(404, "Project not found.");
  if (user.role === "ENGINEER" && p.ownerId !== user.id) throw new HttpError(404, "Project not found.");
  if (user.role === "FINANCE") throw new HttpError(403, "You do not have permission to do this.");
  return p;
}

export function refNoFor(seq: number, date = new Date()) {
  return `BL-${date.getFullYear()}-${String(seq).padStart(4, "0")}`;
}
