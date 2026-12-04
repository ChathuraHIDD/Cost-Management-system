import { z } from "zod";

export const chargeTemplateSchema = z.object({
  code: z.string().trim().min(1).max(30),
  label: z.string().trim().min(1).max(80),
  amount: z.number().min(0).max(1e10),
});

export const settingsSchema = z.object({
  company: z.object({
    name: z.string().trim().min(1).max(120),
    tagline: z.string().trim().max(120),
    address: z.string().trim().max(300),
    phone: z.string().trim().max(60),
    email: z.string().trim().max(120),
    website: z.string().trim().max(120),
    vatNo: z.string().trim().max(60),
  }),
  vatRate: z.number().min(0).max(100),
  marginOptions: z.array(z.number().min(0).max(95)).min(1).max(8),
  defaultMargin: z.number().min(0).max(95),
  defaultCharges: z.array(chargeTemplateSchema).max(30),
  payback: z.object({ rate: z.number().min(0).max(1e6), factor: z.number().min(0).max(1e4) }),
  currency: z.object({
    mode: z.enum(["auto", "manual"]),
    manualRate: z.number().positive().max(1e6),
  }),
  approval: z.object({
    signatoryName: z.string().trim().min(1).max(80),
    signatoryTitle: z.string().trim().max(80),
  }),
  categories: z.array(z.string().trim().min(1).max(60)).min(1).max(50),
  allowRegistration: z.boolean(),
});

export type AppSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: AppSettings = {
  company: {
    name: "BatteryLab",
    tagline: "Stationary Power Systems",
    address: "",
    phone: "",
    email: "",
    website: "",
    vatNo: "",
  },
  vatRate: 18,
  marginOptions: [20, 25, 30],
  defaultMargin: 20,
  defaultCharges: [
    { code: "CEBCLEAR", label: "Clearance Charges", amount: 0 },
    { code: "CEBCONN", label: "Connection Charges", amount: 0 },
    { code: "CHAENG", label: "Chartered Engineer Fee", amount: 0 },
    { code: "INST", label: "Installation Charges", amount: 70000 },
    { code: "CONSULT", label: "Consultant", amount: 0 },
    { code: "TRASP", label: "Transport", amount: 10000 },
    { code: "STAFF", label: "Staff Welfare", amount: 10000 },
    { code: "MISC", label: "Misc", amount: 10000 },
  ],
  payback: { rate: 19, factor: 110 },
  currency: { mode: "auto", manualRate: 300 },
  approval: { signatoryName: "Mr. Lahiru", signatoryTitle: "Finance Director" },
  categories: [
    "Inverters",
    "Hybrid Kits & Batteries",
    "Solar Panels",
    "Protection & Switchgear",
    "Enclosures",
    "Cables & Wires",
    "Terminals & Accessories",
    "Conduits & Fittings",
    "Mounting & Roofing",
    "Consumables",
    "General",
  ],
  allowRegistration: true,
};

/** Merge stored (possibly partial / older) settings over defaults. */
export function withDefaults(stored: Partial<AppSettings> | null | undefined): AppSettings {
  const s = stored ?? {};
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    company: { ...DEFAULT_SETTINGS.company, ...(s.company ?? {}) },
    payback: { ...DEFAULT_SETTINGS.payback, ...(s.payback ?? {}) },
    currency: { ...DEFAULT_SETTINGS.currency, ...(s.currency ?? {}) },
    approval: { ...DEFAULT_SETTINGS.approval, ...(s.approval ?? {}) },
  };
}
