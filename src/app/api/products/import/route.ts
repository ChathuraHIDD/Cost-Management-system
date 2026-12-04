import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, ok, route } from "@/lib/server/http";
import { getSettings } from "@/lib/server/settings";
import { parsePriceList } from "@/lib/server/pdf-import";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024; // Vercel request bodies are limited to 4.5 MB

/**
 * Reads a supplier price list PDF and returns the rows it found, matched to the catalogue.
 * The file is processed in memory only — it is never written to disk or the database.
 */
export const POST = route(async (req) => {
  await requireUser(["ENGINEER", "ADMIN"]);
  let form: FormData;
  try { form = await req.formData(); } catch { throw new HttpError(400, "Upload a PDF file."); }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Upload a PDF file.");
  if (file.size > MAX_BYTES) throw new HttpError(413, "The PDF is larger than 4 MB. Split it or export a smaller file.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new HttpError(400, "This file is not a PDF.");

  const [catalog, settings] = await Promise.all([
    prisma.product.findMany({ where: { archived: false }, select: { id: true, code: true, description: true, detail: true, priceExclVat: true } }),
    getSettings(),
  ]);
  let result;
  try {
    result = await parsePriceList(bytes, catalog, settings.vatRate);
  } catch (e) {
    console.error("[import] pdf parse failed", e);
    throw new HttpError(422, "This PDF could not be read. If it is a scanned image, ask the supplier for a digital PDF.");
  }
  if (!result.rows.length) {
    throw new HttpError(422, result.lines ? "No product lines with prices were found in this PDF." : "This PDF has no readable text (it may be a scanned image). Ask the supplier for a digital PDF.");
  }
  return ok({ fileName: file.name, ...result });
});
