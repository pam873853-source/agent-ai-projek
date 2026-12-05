import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { z } from "zod";

export const GET = route<{ id: string }>(async (_req, { user, params }) => {
  const conv = await one(`SELECT c.id, c.title, c.mode, c.project_id, p.name AS project_name FROM conversations c LEFT JOIN projects p ON p.id = c.project_id WHERE c.id = $1 AND c.user_id = $2`, [params.id, user.id]);
  if (!conv) throw new HttpError(404, "Percakapan tidak ditemukan");
  const messages = await query(`SELECT id, role, agent_id, task_id, content, attachments, status, created_at FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC`, [params.id]);
  return json({ conversation: conv, messages });
});

export const PATCH = route<{ id: string }>(async (req, { user, params }) => {
  const { title } = z.object({ title: z.string().trim().min(1).max(120) }).parse(await readJson(req));
  await query(`UPDATE conversations SET title = $3 WHERE id = $1 AND user_id = $2`, [params.id, user.id, title]);
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, { user, params }) => {
  await query(`DELETE FROM conversations WHERE id = $1 AND user_id = $2`, [params.id, user.id]);
  return json({ ok: true });
});
