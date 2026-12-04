import { cn } from "@/lib/format";

export const SUPPORT_EMAIL = "batterylabdigital@gmail.com";

/** Developer credit and support contact. */
export function Credit({ className, tone = "muted" }: { className?: string; tone?: "muted" | "inverse" }) {
  const link = tone === "inverse" ? "text-white/70 hover:text-white" : "text-brand hover:underline";
  return (
    <div className={cn("leading-relaxed", className)}>
      Professionally developed by <span className="whitespace-nowrap font-semibold">BatteryLab Digital</span>
      <br />
      Support:{" "}
      <a href={`mailto:${SUPPORT_EMAIL}`} className={cn("font-medium", link)}>
        {SUPPORT_EMAIL}
      </a>
    </div>
  );
}
