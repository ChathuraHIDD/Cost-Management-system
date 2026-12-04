"use client";
import { useState } from "react";
import useSWR from "swr";
import { KeyRound, Lock, Pencil, Trash2, Unlock, UserPlus, Users } from "lucide-react";
import { api, fetcher } from "@/lib/client/api";
import { cn, fmtDate, fmtRelative } from "@/lib/format";
import { useSession } from "@/components/providers/session";
import { useConfirm } from "@/components/providers/confirm";
import { useToast } from "@/components/providers/toast";
import { Card, EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/ui/card";
import { Badge, RoleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Switch } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PasswordStrength, passwordIssues } from "@/components/password-strength";

type U = { id: string; username: string; fullName: string; email: string | null; role: string; active: boolean; createdAt: string; lastLoginAt: string | null; lockedUntil: string | null; projectCount: number };
type Form = { id?: string; fullName: string; username: string; email: string; role: string; active: boolean; password: string };

export default function UsersPage() {
  const me = useSession();
  const confirm = useConfirm();
  const toast = useToast();
  const { data, error, mutate } = useSWR<{ users: U[] }>("/api/users", fetcher);
  const [form, setForm] = useState<Form | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pwFor, setPwFor] = useState<U | null>(null);
  const [newPw, setNewPw] = useState("");

  const save = async () => {
    if (!form) return;
    setFormErr(null);
    if (form.fullName.trim().length < 2) return setFormErr("Enter the full name.");
    if (!form.id) {
      if (!/^[A-Za-z0-9._-]{3,40}$/.test(form.username.trim())) return setFormErr("Username: 3–40 letters, numbers, dot, dash or underscore.");
      if (passwordIssues(form.password).length) return setFormErr("Password needs at least 8 characters with a letter and a number.");
    }
    const r = await confirm({ title: form.id ? `Save changes to ${form.username}?` : `Create ${form.role.toLowerCase()} account “${form.username.trim()}”?`, confirmText: form.id ? "Save" : "Create account" });
    if (!r.ok) return;
    setBusy(true);
    try {
      if (form.id) await api(`/api/users/${form.id}`, { method: "PATCH", body: { fullName: form.fullName, email: form.email, role: form.role, active: form.active } });
      else await api("/api/users", { body: { fullName: form.fullName, username: form.username.trim(), email: form.email, role: form.role, password: form.password } });
      toast.success(form.id ? "User updated" : "User created");
      setForm(null);
      mutate();
    } catch (e) { setFormErr(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  };

  const resetPassword = async () => {
    if (!pwFor) return;
    if (passwordIssues(newPw).length) return toast.error("Password needs at least 8 characters with a letter and a number.");
    const r = await confirm({ title: `Reset password for ${pwFor.username}?`, message: "They will be signed out of all devices and must use the new password.", confirmText: "Reset password", tone: "danger" });
    if (!r.ok) return;
    setBusy(true);
    try { await api(`/api/users/${pwFor.id}`, { method: "PATCH", body: { newPassword: newPw } }); toast.success("Password reset", pwFor.username); setPwFor(null); } catch (e) { toast.error(e); } finally { setBusy(false); }
  };

  const unlock = async (u: U) => {
    try { await api(`/api/users/${u.id}`, { method: "PATCH", body: { unlock: true } }); toast.success("Account unlocked", u.username); mutate(); } catch (e) { toast.error(e); }
  };

  const remove = async (u: U) => {
    const r = await confirm({
      title: `Delete ${u.fullName}?`,
      message: u.projectCount ? `${u.fullName} owns ${u.projectCount} project(s). Accounts with projects cannot be deleted — disable the account instead.` : "This account will be permanently deleted.",
      reason: "required",
      confirmText: "Delete user",
      tone: "danger",
    });
    if (!r.ok) return;
    try { await api(`/api/users/${u.id}`, { method: "DELETE", body: { reason: r.reason } }); toast.success("User deleted"); mutate(); } catch (e) { toast.error(e); }
  };

  return (
    <div>
      <PageHeader
        title="User management"
        subtitle="Create, edit, disable or remove accounts. Only administrators can manage users."
        actions={<Button onClick={() => { setFormErr(null); setForm({ fullName: "", username: "", email: "", role: "ENGINEER", active: true, password: "" }); }}><UserPlus className="h-4 w-4" /> Add user</Button>}
      />
      <Card>
        {error ? <div className="p-5"><ErrorBlock error={error} onRetry={() => mutate()} /></div> : !data ? <LoadingBlock /> : data.users.length === 0 ? <EmptyState icon={<Users className="h-6 w-6" />} title="No users" /> : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">User</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Projects</th>
                  <th className="px-3 py-3">Last sign-in</th>
                  <th className="px-3 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => {
                  const locked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
                  return (
                    <tr key={u.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                      <td className="px-5 py-3">
                        <div className="font-medium">{u.fullName} {u.id === me.id && <span className="text-xs text-muted">(you)</span>}</div>
                        <div className="text-xs text-muted">@{u.username}{u.email ? ` · ${u.email}` : ""}</div>
                      </td>
                      <td className="px-3 py-3"><RoleBadge role={u.role} /></td>
                      <td className="px-3 py-3">
                        {locked ? <Badge tone="warning" dot>Locked</Badge> : u.active ? <Badge tone="success" dot>Active</Badge> : <Badge dot>Disabled</Badge>}
                      </td>
                      <td className="num px-3 py-3 text-right">{u.projectCount}</td>
                      <td className="px-3 py-3 text-muted">{u.lastLoginAt ? fmtRelative(u.lastLoginAt) : "Never"}</td>
                      <td className="px-3 py-3 text-muted">{fmtDate(u.createdAt)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          {locked && <IconBtn label="Unlock" onClick={() => unlock(u)}><Unlock className="h-4 w-4" /></IconBtn>}
                          <IconBtn label="Edit" onClick={() => { setFormErr(null); setForm({ id: u.id, fullName: u.fullName, username: u.username, email: u.email ?? "", role: u.role, active: u.active, password: "" }); }}><Pencil className="h-4 w-4" /></IconBtn>
                          <IconBtn label="Reset password" onClick={() => { setNewPw(""); setPwFor(u); }}><KeyRound className="h-4 w-4" /></IconBtn>
                          {u.id !== me.id && <IconBtn label="Delete" danger onClick={() => remove(u)}><Trash2 className="h-4 w-4" /></IconBtn>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit user" : "Add user"} footer={<><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save} loading={busy}>{form?.id ? "Save changes" : "Create account"}</Button></>}>
        {form && (
          <div className="grid gap-4">
            {formErr && <div className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{formErr}</div>}
            <Field label="Full name" required><Input value={form.fullName} maxLength={80} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
            <Field label="Username" required hint={form.id ? "Usernames cannot be changed" : undefined}><Input value={form.username} disabled={!!form.id} maxLength={40} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={form.email} maxLength={120} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Role" required>
              <Select value={form.role} disabled={form.id === me.id} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="ENGINEER">Electrical Engineer</option>
                <option value="FINANCE">Finance Director</option>
                <option value="ADMIN">Administrator</option>
              </Select>
            </Field>
            {!form.id && (
              <Field label="Initial password" required>
                <Input type="text" value={form.password} maxLength={128} autoComplete="new-password" onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <PasswordStrength password={form.password} />
              </Field>
            )}
            {form.id && form.id !== me.id && (
              <div className={cn("rounded-lg border border-line p-3")}>
                <Switch checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label={<span className="text-sm">{form.active ? "Account active" : "Account disabled — cannot sign in"}</span>} />
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!pwFor} onClose={() => setPwFor(null)} title={`Reset password · ${pwFor?.username ?? ""}`} footer={<><Button variant="outline" onClick={() => setPwFor(null)}>Cancel</Button><Button variant="danger" onClick={resetPassword} loading={busy}><Lock className="h-4 w-4" /> Reset password</Button></>}>
        <Field label="New password" required>
          <Input type="text" value={newPw} maxLength={128} autoComplete="new-password" onChange={(e) => setNewPw(e.target.value)} />
          <PasswordStrength password={newPw} />
        </Field>
      </Modal>
    </div>
  );
}

function IconBtn({ children, label, onClick, danger }: { children: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button title={label} aria-label={label} onClick={onClick} className={cn("rounded-lg p-2 text-muted transition", danger ? "hover:bg-danger-soft hover:text-danger" : "hover:bg-surface-2 hover:text-fg")}>
      {children}
    </button>
  );
}
