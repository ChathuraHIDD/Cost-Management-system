import { cn } from "@/lib/format";

export function passwordIssues(pw: string): string[] {
  const issues: string[] = [];
  if (pw.length < 8) issues.push("8+ characters");
  if (!/[A-Za-z]/.test(pw)) issues.push("a letter");
  if (!/[0-9]/.test(pw)) issues.push("a number");
  return issues;
}

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return <span className="mt-1 block text-xs text-muted">At least 8 characters with a letter and a number.</span>;
  const issues = passwordIssues(password);
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const level = issues.length ? 0 : score >= 5 ? 3 : score >= 4 ? 2 : 1;
  const labels = ["Too weak", "Fair", "Good", "Strong"];
  const colors = ["bg-danger", "bg-warning", "bg-brand", "bg-success"];
  return (
    <span className="mt-2 block">
      <span className="flex gap-1">
        {[0, 1, 2, 3].map((i) => <span key={i} className={cn("h-1 flex-1 rounded-full", i <= level ? colors[level] : "bg-line")} />)}
      </span>
      <span className="mt-1 block text-xs text-muted">{issues.length ? `Needs ${issues.join(", ")}` : labels[level]}</span>
    </span>
  );
}
