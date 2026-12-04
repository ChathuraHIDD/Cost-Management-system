"use client";
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";

type Ctx = { setDirty: (key: string, dirty: boolean) => void; isDirty: () => boolean };
const DirtyCtx = createContext<Ctx | null>(null);

/** Tracks unsaved edits so navigation can warn before discarding them. */
export function DirtyProvider({ children }: { children: ReactNode }) {
  const keys = useRef(new Set<string>());
  const setDirty = useCallback((k: string, d: boolean) => {
    if (d) keys.current.add(k);
    else keys.current.delete(k);
  }, []);
  const isDirty = useCallback(() => keys.current.size > 0, []);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (keys.current.size) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);
  return <DirtyCtx.Provider value={{ setDirty, isDirty }}>{children}</DirtyCtx.Provider>;
}

export function useDirtyGuard(key: string, dirty: boolean) {
  const c = useContext(DirtyCtx);
  useEffect(() => {
    c?.setDirty(key, dirty);
    return () => c?.setDirty(key, false);
  }, [c, key, dirty]);
}

export function useDirty() {
  const c = useContext(DirtyCtx);
  if (!c) throw new Error("useDirty outside provider");
  return c;
}
