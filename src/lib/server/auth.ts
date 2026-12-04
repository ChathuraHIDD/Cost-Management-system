import "server-only";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession, type Role } from "../session-token";
import { HttpError } from "./http";

export type SafeUser = Pick<User, "id" | "username" | "fullName" | "email" | "role" | "active" | "createdAt" | "lastLoginAt">;

export function toSafeUser(u: User): SafeUser {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function issueSession(u: User) {
  const token = await signSession({ sub: u.id, role: u.role, name: u.fullName, ver: u.tokenVersion });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** Current user, re-validated against the database (disabled users / changed passwords are rejected). */
export async function getCurrentUser(): Promise<User | null> {
  const jar = await cookies();
  const payload = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || !user.active || user.tokenVersion !== payload.ver) return null;
  return user;
}

export async function requireUser(roles?: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Your session has expired. Please sign in again.");
  if (roles && !roles.includes(user.role)) throw new HttpError(403, "You do not have permission to do this.");
  return user;
}
