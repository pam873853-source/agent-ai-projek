import { route, json } from "@/lib/api";
import { one, query } from "@/lib/db";
import { getLiveAgents } from "@/lib/live-status";
import { providerStatuses } from "@/lib/ai-providers/keys";
import { getSystemStatus } from "@/lib/system";
import { BUSY_STATUSES } from "@/config/agents";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, { user }) => {
  const t0 = Date.now();
  const counts = await one<{ completed: number; failed: number; running: number; conversations: number; projects: number }>(
    `SELECT
       (SELECT count(*)::int FROM agent_tasks WHERE user_id = $1 AND status = 'COMPLETED') AS completed,
       (SELECT count(*)::int FROM agent_tasks WHERE user_id = $1 AND status = 'FAILED') AS failed,
       (SELECT count(*)::int FROM agent_tasks WHERE user_id = $1 AND status = 'RUNNING') AS running,
       (SELECT count(*)::int FROM conversations WHERE user_id = $1) AS conversations,
       (SELECT count(*)::int FROM projects WHERE user_id = $1) AS projects`, [user.id]);
  const dbLatency = Date.now() - t0;
  const [agents, providers, system, activity, projects, running, perDay] = await Promise.all([
    getLiveAgents(), providerStatuses(), getSystemStatus(),
    query(`SELECT id, agent_id, level, message, created_at FROM task_logs WHERE user_id = $1 ORDER BY id DESC LIMIT 15`, [user.id]),
    query(`SELECT p.id, p.name, p.source, p.updated_at, (SELECT count(*)::int FROM project_files f WHERE f.project_id = p.id) AS file_count FROM projects p WHERE p.user_id = $1 ORDER BY p.updated_at DESC LIMIT 5`, [user.id]),
    query(`SELECT id, agent_id, title, phase, progress, started_at FROM agent_tasks WHERE user_id = $1 AND status IN ('RUNNING','QUEUED') ORDER BY created_at DESC LIMIT 8`, [user.id]),
    query(`SELECT to_char(d, 'YYYY-MM-DD') AS day,
              (SELECT count(*)::int FROM agent_tasks t WHERE t.user_id = $1 AND t.status='COMPLETED' AND t.created_at::date = d) AS completed,
              (SELECT count(*)::int FROM agent_tasks t WHERE t.user_id = $1 AND t.status='FAILED' AND t.created_at::date = d) AS failed
             FROM generate_series(current_date - 6, current_date, interval '1 day') d`, [user.id]),
  ]);
  return json({
    stats: {
      totalWorkers: agents.length,
      activeWorkers: agents.filter((a) => BUSY_STATUSES.includes(a.status)).length,
      enabledWorkers: agents.filter((a) => a.enabled).length,
      completedTasks: counts?.completed ?? 0, failedTasks: counts?.failed ?? 0, runningTasks: counts?.running ?? 0,
      conversations: counts?.conversations ?? 0, projects: counts?.projects ?? 0,
    },
    agents, providers, system, dbLatency, activity, projects, running, perDay,
  });
});
