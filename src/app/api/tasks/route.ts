import { route, json } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route(async (req, { user }) => {
  const sp = new URL(req.url).searchParams;
  const status = sp.get("status");
  const agent = sp.get("agent");
  const limit = Math.min(200, Number(sp.get("limit") ?? 100) || 100);
  const rows = await query(
    `SELECT t.id, t.agent_id, t.assigned_by, t.title, t.status, t.phase, t.progress, t.error, t.attempts, t.provider_used, t.model_used,
            t.conversation_id, t.project_id, t.parent_task_id, t.created_at, t.started_at, t.completed_at
       FROM agent_tasks t
      WHERE t.user_id = $1 AND ($2::text IS NULL OR t.status = $2) AND ($3::text IS NULL OR t.agent_id = $3)
      ORDER BY t.created_at DESC LIMIT $4`,
    [user.id, status || null, agent || null, limit],
  );
  return json({ tasks: rows });
});
