import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export function ok<T>(data: T, init?: number) {
  return NextResponse.json(data, { status: init ?? 200, headers: { "Cache-Control": "no-store" } });
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route handler with consistent JSON error handling. */
export function route<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
      }
      if (e instanceof ZodError) {
        const first = e.issues[0];
        const where = first?.path?.length ? ` (${first.path.join(".")})` : "";
        return NextResponse.json(
          { error: `${first?.message ?? "Invalid input"}${where}`, details: e.issues },
          { status: 400 },
        );
      }
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2002") return NextResponse.json({ error: "A record with this value already exists." }, { status: 409 });
        if (e.code === "P2025") return NextResponse.json({ error: "Record not found." }, { status: 404 });
        if (e.code === "P2003") return NextResponse.json({ error: "This record is in use and cannot be removed." }, { status: 409 });
      }
      console.error("[api] unhandled error", e);
      return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Invalid request body.");
  }
}

export type IdCtx = { params: Promise<{ id: string }> };
