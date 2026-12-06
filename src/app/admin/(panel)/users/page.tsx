"use client";
import { useConfirm } from "@/components/ui/confirm";
import { useEffect, useState } from "react";
import { Ban, Copy, KeyRound, LogOut, Search, ShieldCheck, Trash2, UserCheck } from "lucide-react";
import { Badge, Button, Card, Input, Modal, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api, timeAgo } from "@/lib/client";

interface U { id: string; username: string; email: string | null; name: string; role: string; status: string; must_change_password: boolean; last_login_at: string | null; created_at: string; tasks: number; conversations: number; sessions: number }

export default function AdminUsers() {
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<U[] | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [link, setLink] = useState("");
  const load = (query = q) => api<{ users: U[] }>(`/api/admin/users?q=${encodeURIComponent(query)}`).then((d) => setUsers(d.users)).catch(() => setUsers([]));
  useEffect(() => { const t = setTimeout(() => load(q), 250); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = async (u: U, body: object, msg: string) => {
    try { const r = await api<any>(`/api/admin/users/${u.id}`, { method: "PATCH", json: body }); if (r.link) setLink(r.link); else toast("success", msg); load(); if (detail) openDetail(u.id); }
    catch (e: any) { toast("error", "Gagal", e.message); }
  };
  const remove = async (u: U) => {
    if (!(await confirm({ title: "Hapus pengguna ini?", description: <>Akun <b className="text-fg">{u.username}</b> beserta seluruh datanya akan dihapus permanen.</>, confirmLabel: "Hapus pengguna", tone: "danger", icon: "trash" }))) return;
    try { await api(`/api/admin/users/${u.id}`, { method: "DELETE" }); toast("success", "Pengguna dihapus"); setDetail(null); load(); } catch (e: any) { toast("error", "Gagal", e.message); }
  };
  const actions = (u: any) => (<>
                  <button title={u.status === "BLOCKED" ? "Aktifkan" : "Blokir"} onClick={() => patch(u, { status: u.status === "BLOCKED" ? "ACTIVE" : "BLOCKED" }, u.status === "BLOCKED" ? "Pengguna diaktifkan" : "Pengguna diblokir")} className="grid size-8 place-items-center rounded text-muted hover:bg-card-2 hover:text-fg">{u.status === "BLOCKED" ? <UserCheck className="size-4" /> : <Ban className="size-4" />}</button>
                  <button title={u.role === "ADMIN" ? "Jadikan USER" : "Jadikan ADMIN"} onClick={async () => (await confirm({ title: `Jadikan ${u.username} ${u.role === "ADMIN" ? "USER" : "ADMIN"}?`, description: u.role === "ADMIN" ? "Akses Admin Panel pengguna ini akan dicabut." : "Pengguna ini akan mendapat akses penuh ke Admin Panel.", confirmLabel: "Ubah role", tone: "warn", icon: "warning" })) && patch(u, { role: u.role === "ADMIN" ? "USER" : "ADMIN" }, "Role diperbarui")} className="grid size-8 place-items-center rounded text-muted hover:bg-card-2 hover:text-fg"><ShieldCheck className="size-4" /></button>
                  <button title="Buat tautan reset password" onClick={() => patch(u, { action: "reset-link" }, "")} className="grid size-8 place-items-center rounded text-muted hover:bg-card-2 hover:text-fg"><KeyRound className="size-4" /></button>
                  <button title="Cabut semua session" onClick={() => patch(u, { action: "revoke-sessions" }, "Session dicabut")} className="grid size-8 place-items-center rounded text-muted hover:bg-card-2 hover:text-fg"><LogOut className="size-4" /></button>
                  <button title="Hapus" onClick={() => remove(u)} className="grid size-8 place-items-center rounded text-muted hover:bg-card-2 hover:text-danger"><Trash2 className="size-4" /></button>
  </>);
  const openDetail = async (id: string) => { try { setDetail(await api(`/api/admin/users/${id}`)); } catch (e: any) { toast("error", "Gagal", e.message); } };
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="text-2xl font-semibold tracking-tight">User Management</h1><p className="mt-1 text-sm text-muted">Blokir, ubah role, cabut session, buat tautan reset password, atau hapus pengguna.</p></div>
        <div className="relative w-full sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dim" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari username/email" className="pl-9" aria-label="Cari pengguna" /></div>
      </div>
      <Card className="overflow-hidden p-0">
        {!users ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div> : (
          <>
          <ul className="divide-y divide-line lg:hidden">
            {users.map((u) => (
              <li key={u.id} className="space-y-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <button onClick={() => openDetail(u.id)} className="min-w-0 text-left hover:underline"><p className="truncate font-medium">{u.username}</p><p className="truncate text-xs text-muted">{u.email ?? "—"}</p></button>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1"><Badge tone={u.role === "ADMIN" ? "solid" : "default"}>{u.role}</Badge><Badge tone={u.status === "BLOCKED" ? "danger" : "ok"}>{u.status}</Badge></div>
                </div>
                {u.must_change_password && <p className="text-[10px] text-warn">wajib ganti password</p>}
                <p className="font-mono text-[11px] text-muted">{u.tasks} tugas · {u.conversations} chat · {u.sessions} session · login {u.last_login_at ? timeAgo(u.last_login_at) : "—"}</p>
                <div className="flex flex-wrap gap-1">{actions(u)}</div>
              </li>
            ))}
          </ul>
          <div className="hidden lg:block"><table className="w-full table-fixed text-sm">
            <thead className="border-b border-line text-left text-xs text-muted"><tr>{["Pengguna", "Role", "Status", "Aktivitas", "Login terakhir", ""].map((h, i) => <th key={h} className={`px-4 py-3 font-medium ${i === 0 ? "w-[24%]" : i === 5 ? "w-[200px]" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>{users.map((u) => (
              <tr key={u.id} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-3"><button onClick={() => openDetail(u.id)} className="max-w-full text-left hover:underline"><p className="truncate font-medium">{u.username}</p><p className="truncate text-xs text-muted">{u.email ?? "—"}</p></button></td>
                <td className="px-4 py-3"><Badge tone={u.role === "ADMIN" ? "solid" : "default"}>{u.role}</Badge></td>
                <td className="px-4 py-3"><Badge tone={u.status === "BLOCKED" ? "danger" : "ok"}>{u.status}</Badge>{u.must_change_password && <span className="ml-1 text-[10px] text-warn">wajib ganti pw</span>}</td>
                <td className="px-4 py-3 font-mono text-[11px] leading-relaxed text-muted">{u.tasks} tugas · {u.conversations} chat · {u.sessions} session</td>
                <td className="px-4 py-3 text-xs text-muted">{u.last_login_at ? timeAgo(u.last_login_at) : "—"}</td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1">
                  {actions(u)}
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
          </>
        )}
      </Card>
      <Modal open={!!link} onClose={() => setLink("")} title="Tautan reset password">
        <p className="text-sm text-muted">Berlaku 30 menit dan hanya bisa dipakai sekali. Kirimkan ke pengguna melalui saluran aman.</p>
        <div className="mt-3 flex gap-2"><Input readOnly value={link} aria-label="Tautan reset" /><Button onClick={() => { navigator.clipboard.writeText(link); toast("success", "Disalin"); }}><Copy className="size-4" /></Button></div>
      </Modal>
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.user.username ?? ""} wide>
        {detail && (
          <div className="space-y-4 text-sm">
            <p className="text-muted">{detail.user.name} · {detail.user.email ?? "tanpa email"} · terdaftar {timeAgo(detail.user.created_at)}</p>
            <p className="font-mono text-xs">{detail.usage?.requests ?? 0} request API · {detail.usage?.tokens ?? 0} token</p>
            <div><p className="mb-1 text-xs text-muted">Tugas terbaru</p>{detail.tasks.length === 0 ? <p className="text-xs text-dim">—</p> : detail.tasks.map((t: any) => <p key={t.id} className="flex justify-between border-b border-line/60 py-1 text-xs"><span className="truncate">{t.agent_id.toUpperCase()} · {t.title}</span><span className="font-mono">{t.status}</span></p>)}</div>
            <div><p className="mb-1 text-xs text-muted">Session aktif</p>{detail.sessions.length === 0 ? <p className="text-xs text-dim">—</p> : detail.sessions.map((s: any) => <p key={s.id} className="truncate py-1 font-mono text-[11px] text-muted">{s.ip ?? "—"} · {s.user_agent ?? "—"} · {timeAgo(s.last_seen_at)}</p>)}</div>
          </div>
        )}
      </Modal>
    </div>
  );
}
