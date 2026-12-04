/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/format";

/** Brand logo with light/dark variants. `forceLight` keeps the dark-text version (used in printed reports). */
export function Logo({ className, forceLight }: { className?: string; forceLight?: boolean }) {
  return (
    <span className={cn("inline-block", className)}>
      <img src="/brand/logo-light.png" alt="BatteryLab — Stationary Power Systems" className={cn("h-full w-auto", !forceLight && "dark:hidden")} />
      {!forceLight && <img src="/brand/logo-dark.png" alt="" aria-hidden className="hidden h-full w-auto dark:block" />}
    </span>
  );
}
