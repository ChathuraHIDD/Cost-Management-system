import { z } from "zod";
import { MAX_MARGIN } from "./calc";

const str = (max: number) => z.string().trim().max(max);
const money = z.number().finite().min(0).max(1e11);

export const sheetItemSchema = z.object({
  key: z.string().min(1).max(80),
  productId: z.string().max(40).nullish(),
  code: str(60).min(1, "Item code is required"),
  description: str(200).min(1, "Description is required"),
  detail: str(120).default(""),
  supplier: str(120).default(""),
  unit: str(20).default("Nos"),
  unitPrice: money,
  qty: z.number().finite().gt(0, "Quantity must be greater than zero").max(1e7),
  vat: z.boolean(),
});

export const sheetChargeSchema = z.object({
  key: z.string().min(1).max(80),
  code: str(30).default(""),
  label: str(80).min(1, "Charge name is required"),
  amount: money,
});

export const sheetCustomerSchema = z.object({
  customerName: str(120).min(1, "Customer name is required"),
  address: str(300).default(""),
  mobile: str(40).default(""),
  inverter: str(120).default(""),
  systemSize: str(80).default(""),
  systemSizeKw: z.number().finite().min(0).max(1e5).nullable(),
  panelSize: str(80).default(""),
  noOfPanels: z.number().int().min(0).max(1e6).nullable(),
  monthlyBill: money.nullable(),
  rate: z.number().finite().min(0).max(1e6),
  factor: z.number().finite().min(0).max(1e4),
});

export const sheetSchema = z.object({
  customer: sheetCustomerSchema,
  items: z.array(sheetItemSchema).max(1000),
  charges: z.array(sheetChargeSchema).max(50),
  marginPct: z.number().finite().min(0).max(MAX_MARGIN, `Margin must be ${MAX_MARGIN}% or less`),
  vatRate: z.number().finite().min(0).max(100),
  vatOnFinal: z.boolean(),
  notes: str(4000).default(""),
});

export const reasonSchema = z.string({ error: "Please give a reason" }).trim().min(3, "Please give a reason (at least 3 characters)").max(500);

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(40)
  .regex(/^[A-Za-z0-9._-]+$/, "Username may contain letters, numbers, dot, dash and underscore only");

export const productSchema = z.object({
  code: str(60).min(1, "Item code is required"),
  description: str(200).min(1, "Description is required"),
  detail: str(120).default(""),
  supplier: str(120).default(""),
  category: str(60).min(1).default("General"),
  unit: str(20).min(1).default("Nos"),
  priceExclVat: money,
});

export const kitSchema = z.object({
  name: z.string().trim().min(2, "Enter a name for the list").max(60),
  description: z.string().trim().max(300).default(""),
  items: z
    .array(z.object({ code: z.string().trim().min(1).max(60), qty: z.number().finite().gt(0).max(1e7) }))
    .min(1, "The list needs at least one item")
    .max(500),
});

export const signatureSchema = z
  .string()
  .max(400_000, "Signature image is too large")
  .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, "Please sign before continuing");
