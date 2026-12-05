import { route, json } from "@/lib/api";
import { one, query } from "@/lib/db";
import { getLiveAgents } from "@/lib/live-status";
import { getSystemStatus } from "@/lib/system";
import { BUSY_STATUSES } from "@/config/agents";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const c = await one<Record<string, number>>(`SELECT
    (SELECT count(*)::int FROM users) AS users,
    (SELECT count(*)::int FROM users WHERE status='BLOCKED') AS blocked,
    (SELECT count(*)::int FROM agent_tasks) AS tasks,
    (SELECT count(*)::int FROM agent_tasks WHERE status='FAILED') AS failed,
    (SELECT count(*)::int FROM agent_tasks WHERE status='RUNNING') AS running,
    (SELECT count(*)::int FROM api_usage) AS requests,
    (SELECT count(*)::int FROM api_usage WHERE success = false) AS request_errors,
    (SELECT coalesce(sum(input_tokens + output_tokens),0)::bigint FROM api_usage) AS tokens,
    (SELECT count(*)::int FROM sessions WHERE expires_at > now() AND last_seen_at > now() - interval '15 minutes') AS online`);
  const [agents, system, recentUsers] = await Promise.all([
    getLiveAgents(), getSystemStatus(),
    query(`SELECT id, username, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 5`),
  ]);
  return json({ counts: { ...c, tokens: Number(c?.tokens ?? 0) }, activeAgents: agents.filter((a) => BUSY_STATUSES.includes(a.status)).length, enabledAgents: agents.filter((a) => a.enabled).length, agents, system, recentUsers });
}, { admin: true });
