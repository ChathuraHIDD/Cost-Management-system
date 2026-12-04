"use client";
import Link from "next/link";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { PasswordStrength } from "@/components/password-strength";

export default function RegisterPage() {
  const [f, setF] = useState({ fullName: "", username: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (f.fullName.trim().length < 2) return setError("Please enter your full name.");
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(f.username.trim())) return setError("Username must be 3–40 characters: letters, numbers, dot, dash or underscore.");
    if (f.password !== f.confirm) return setError("The passwords do not match.");
    setLoading(true);
    try {
      await api("/api/auth/register", { body: { fullName: f.fullName, username: f.username.trim(), email: f.email, password: f.password } });
      window.location.href = "/dashboard";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <h2 className="text-2xl font-semibold tracking-tight">Create engineer account</h2>
      <p className="mt-1.5 text-sm text-muted">For electrical engineers preparing project cost sheets.</p>
      {error && <div className="mt-6 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger" role="alert">{error}</div>}
      <div className="mt-6 space-y-4">
        <Field label="Full name" required><Input autoFocus value={f.fullName} onChange={set("fullName")} maxLength={80} autoComplete="name" /></Field>
        <Field label="Username" required><Input value={f.username} onChange={set("username")} maxLength={40} autoComplete="username" /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set("email")} maxLength={120} autoComplete="email" /></Field>
        <Field label="Password" required>
          <Input type="password" value={f.password} onChange={set("password")} maxLength={128} autoComplete="new-password" />
          <PasswordStrength password={f.password} />
        </Field>
        <Field label="Confirm password" required error={f.confirm && f.confirm !== f.password ? "Passwords do not match" : null}>
          <Input type="password" value={f.confirm} onChange={set("confirm")} maxLength={128} autoComplete="new-password" />
        </Field>
      </div>
      <Button type="submit" size="lg" className="mt-6 w-full" loading={loading}>
        {!loading && <UserPlus className="h-4 w-4" />} Create account
      </Button>
      <p className="mt-6 text-center text-sm text-muted">
        Already registered? <Link href="/login" className="font-semibold text-brand hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
