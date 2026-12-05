import { route, json } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route(async (_req, { user }) => {
  const rows = await query(`SELECT id, ip, user_agent, created_at, last_seen_at, expires_at FROM sessions WHERE user_id = $1 AND expires_at > now() ORDER BY last_seen_at DESC`, [user.id]);
  return json({ sessions: rows.map((r) => ({ ...r, current: r.id === user.sessionId })) });
}, { skipMaintenance: true });

export const DELETE = route(async (req, { user }) => {
  const id = new URL(req.url).searchParams.get("id");
  if (id) await query(`DELETE FROM sessions WHERE id = $1 AND user_id = $2 AND id <> $3`, [id, user.id, user.sessionId]);
  else await query(`DELETE FROM sessions WHERE user_id = $1 AND id <> $2`, [user.id, user.sessionId]);
  return json({ ok: true });
}, { skipMaintenance: true });
