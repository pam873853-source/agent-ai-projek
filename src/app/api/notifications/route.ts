import { route, json, readJson } from "@/lib/api";
import { query } from "@/lib/db";
import { z } from "zod";

export const GET = route(async (_req, { user }) => {
  const rows = await query(`SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [user.id]);
  return json({ notifications: rows });
}, { skipMaintenance: true });

export const POST = route(async (req, { user }) => {
  const { id } = z.object({ id: z.string().uuid().optional() }).parse(await readJson(req));
  if (id) await query(`UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2`, [id, user.id]);
  else await query(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [user.id]);
  return json({ ok: true });
}, { skipMaintenance: true });
