"use client";
import { useState } from "react";
import { KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { api } from "@/lib/client/api";
import { useSession } from "@/components/providers/session";
import { useToast } from "@/components/providers/toast";
import { useConfirm } from "@/components/providers/confirm";
import { Card, CardHeader, PageHeader } from "@/components/ui/card";
import { RoleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { PasswordStrength, passwordIssues } from "@/components/password-strength";
import { MySignatureCard } from "@/components/my-signature-card";

export default function AccountPage() {
  const user = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [profile, setProfile] = useState({ fullName: user.fullName, email: user.email ?? "" });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const saveProfile = async () => {
    if (profile.fullName.trim().length < 2) return toast.error("Enter your full name.");
    setBusy("profile");
    try { await api("/api/account", { method: "PATCH", body: profile }); toast.success("Profile updated"); window.location.reload(); } catch (e) { toast.error(e); } finally { setBusy(null); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    if (!pw.current) return setPwErr("Enter your current password.");
    if (passwordIssues(pw.next).length) return setPwErr("New password needs at least 8 characters with a letter and a number.");
    if (pw.next !== pw.confirm) return setPwErr("The new passwords do not match.");
    const r = await confirm({ title: "Change your password?", message: "You will stay signed in here, and every other device will be signed out." });
    if (!r.ok) return;
    setBusy("pw");
    try {
      await api("/api/auth/password", { body: { currentPassword: pw.current, newPassword: pw.next } });
      setPw({ current: "", next: "", confirm: "" });
      toast.success("Password changed");
    } catch (err) { setPwErr(err instanceof Error ? err.message : "Failed"); } finally { setBusy(null); }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Account" subtitle="Your profile and sign-in security." />
      <div className="space-y-6">
        <Card>
          <CardHeader icon={<UserRound className="h-4 w-4" />} title="Profile" actions={<RoleBadge role={user.role} />} />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Username" hint="Usernames cannot be changed"><Input value={user.username} disabled /></Field>
            {user.role === "FINANCE" ? (
              <Field label="Full name" hint="Managed by the administrator"><Input value={user.fullName} disabled /></Field>
            ) : (
              <>
                <Field label="Full name" required><Input value={profile.fullName} maxLength={80} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} /></Field>
                <Field label="Email"><Input type="email" value={profile.email} maxLength={120} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></Field>
                <div className="flex items-end justify-end"><Button onClick={saveProfile} loading={busy === "profile"}>Save profile</Button></div>
              </>
            )}
          </div>
        </Card>
        <MySignatureCard />
        <Card>
          <CardHeader icon={<KeyRound className="h-4 w-4" />} title="Change password" subtitle="Use at least 8 characters with a letter and a number" />
          <form className="grid gap-4 p-5" onSubmit={changePassword} noValidate>
            {pwErr && <div className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{pwErr}</div>}
            <Field label="Current password" required><Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="New password" required>
                <Input type="password" autoComplete="new-password" value={pw.next} maxLength={128} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                <PasswordStrength password={pw.next} />
              </Field>
              <Field label="Confirm new password" required error={pw.confirm && pw.confirm !== pw.next ? "Passwords do not match" : null}>
                <Input type="password" autoComplete="new-password" value={pw.confirm} maxLength={128} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
              </Field>
            </div>
            <div className="flex items-center justify-between gap-4">
              <p className="flex items-center gap-2 text-xs text-muted"><ShieldCheck className="h-4 w-4" /> Other devices will be signed out.</p>
              <Button type="submit" loading={busy === "pw"}>Change password</Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
