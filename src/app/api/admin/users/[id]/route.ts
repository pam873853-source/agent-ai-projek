import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { clientInfo } from "@/lib/auth";
import { adminLog } from "@/lib/system";
import { randomToken, sha256 } from "@/lib/security/crypto";
import { z } from "zod";

const patchSchema = z.object({
  status: z.enum(["ACTIVE", "BLOCKED"]).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
  action: z.enum(["reset-link", "revoke-sessions"]).optional(),
});

async function guardLastAdmin(targetId: string) {
  const t = await one<{ role: string }>(`SELECT role FROM users WHERE id = $1`, [targetId]);
  if (!t) throw new HttpError(404, "Pengguna tidak ditemukan");
  if (t.role === "ADMIN") {
    const n = await one<{ n: number }>(`SELECT count(*)::int AS n FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'`);
    if ((n?.n ?? 0) <= 1) throw new HttpError(400, "Tidak bisa mengubah admin aktif terakhir");
  }
}

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const user = await one(`SELECT id, username, email, name, role, status, last_login_at, created_at FROM users WHERE id = $1`, [params.id]);
  if (!user) throw new HttpError(404, "Pengguna tidak ditemukan");
  const [tasks, sessions, usage] = await Promise.all([
    query(`SELECT id, agent_id, title, status, created_at FROM agent_tasks WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [params.id]),
    query(`SELECT id, ip, user_agent, last_seen_at, created_at FROM sessions WHERE user_id = $1 AND expires_at > now() ORDER BY last_seen_at DESC`, [params.id]),
    one(`SELECT count(*)::int AS requests, coalesce(sum(input_tokens + output_tokens),0)::int AS tokens FROM api_usage WHERE user_id = $1`, [params.id]),
  ]);
  return json({ user, tasks, sessions, usage });
}, { admin: true });

export const PATCH = route<{ id: string }>(async (req, { user, params }) => {
  const d = patchSchema.parse(await readJson(req));
  const { ip } = await clientInfo();
  if (params.id === user.id && (d.status === "BLOCKED" || d.role === "USER")) throw new HttpError(400, "Tidak bisa memblokir/menurunkan akun sendiri");
  if (d.status === "BLOCKED" || d.role === "USER") await guardLastAdmin(params.id);
  if (d.action === "reset-link") {
    const token = randomToken(32);
    await query(`INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '30 minutes')`, [params.id, sha256(token)]);
    await adminLog(user.id, "user.reset_link", params.id, {}, ip);
    return json({ link: `${process.env.APP_URL ?? new URL(req.url).origin}/reset-password?token=${token}` });
  }
  if (d.action === "revoke-sessions") {
    await query(`DELETE FROM sessions WHERE user_id = $1`, [params.id]);
    await adminLog(user.id, "user.revoke_sessions", params.id, {}, ip);
    return json({ ok: true });
  }
  await query(`UPDATE users SET status = COALESCE($2, status), role = COALESCE($3, role), updated_at = now() WHERE id = $1`, [params.id, d.status ?? null, d.role ?? null]);
  if (d.status === "BLOCKED") await query(`DELETE FROM sessions WHERE user_id = $1`, [params.id]);
  await adminLog(user.id, "user.update", params.id, d, ip);
  return json({ ok: true });
}, { admin: true });

export const DELETE = route<{ id: string }>(async (_req, { user, params }) => {
  if (params.id === user.id) throw new HttpError(400, "Tidak bisa menghapus akun sendiri");
  await guardLastAdmin(params.id);
  const target = await one<{ username: string }>(`SELECT username FROM users WHERE id = $1`, [params.id]);
  await query(`DELETE FROM users WHERE id = $1`, [params.id]);
  await adminLog(user.id, "user.delete", params.id, { username: target?.username }, (await clientInfo()).ip);
  return json({ ok: true });
}, { admin: true });
