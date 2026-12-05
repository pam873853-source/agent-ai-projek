import { route, json } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export const GET = route<{ id: string }>(async (_req, { user, params }) => {
  const task = await one(`SELECT * FROM agent_tasks WHERE id = $1 AND user_id = $2`, [params.id, user.id]);
  if (!task) throw new HttpError(404, "Tugas tidak ditemukan");
  const logs = await query(`SELECT id, agent_id, level, message, created_at FROM task_logs WHERE task_id = $1 ORDER BY id`, [params.id]);
  const children = await query(`SELECT id, agent_id, title, status FROM agent_tasks WHERE parent_task_id = $1 ORDER BY created_at`, [params.id]);
  return json({ task, logs, children });
});
