// Edge-safe JWT helpers (used by middleware and server code).
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "bl_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type Role = "ADMIN" | "ENGINEER" | "FINANCE";
export type SessionPayload = { sub: string; role: Role; name: string; ver: number };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set (32+ characters)");
    return new TextEncoder().encode("dev-only-insecure-secret-change-me-please-0000");
  }
  return new TextEncoder().encode(s);
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT({ role: p.role, name: p.name, ver: p.ver })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return { sub: payload.sub, role: payload.role as Role, name: String(payload.name ?? ""), ver: Number(payload.ver ?? 0) };
  } catch {
    return null;
  }
}

export const HOME_BY_ROLE: Record<Role, string> = {
  ADMIN: "/dashboard",
  ENGINEER: "/dashboard",
  FINANCE: "/dashboard",
};
