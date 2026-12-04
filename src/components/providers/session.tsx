"use client";
import { createContext, useContext, type ReactNode } from "react";

export type SessionUser = { id: string; username: string; fullName: string; email: string | null; role: "ADMIN" | "ENGINEER" | "FINANCE" };
const Ctx = createContext<SessionUser | null>(null);

export function SessionProvider({ user, children }: { user: SessionUser; children: ReactNode }) {
  return <Ctx.Provider value={user}>{children}</Ctx.Provider>;
}

export function useSession(): SessionUser {
  const u = useContext(Ctx);
  if (!u) throw new Error("useSession outside provider");
  return u;
}
