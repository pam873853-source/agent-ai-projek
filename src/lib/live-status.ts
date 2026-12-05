import "server-only";
import type { AgentId, AgentStatus } from "@/config/agents";
import { query } from "@/lib/db";
import { reapStaleTasks } from "@/agents/communication";

export interface LiveAgent {
  id: AgentId; name: string; role: string; enabled: boolean; status: AgentStatus;
  taskTitle: string | null; progress: number; activeTasks: number; provider: string; model: string; connection: string;
}

let lastReap = 0;

/**
 * Real agent status derived from the task table — not from animations.
 * RUNNING task → its phase; recent finish (<10s) → SUCCESS/ERROR; disabled → OFFLINE; otherwise IDLE.
 */
export async function getLiveAgents(): Promise<LiveAgent[]> {
  if (Date.now() - lastReap > 60_000) {
    lastReap = Date.now();
    await reapStaleTasks().catch(() => {});
  }
  const rows = await query<{
    id: AgentId; name: string; role: string; enabled: boolean; last_status: string; last_status_at: Date;
    provider: string; model: string; connection_status: string; phase: string | null; title: string | null; progress: number | null; active: string;
  }>(
    `SELECT a.id, a.name, a.role, a.enabled, a.last_status, a.last_status_at, c.provider, c.model, c.connection_status,
            t.phase, t.title, t.progress,
            (SELECT count(*) FROM agent_tasks x WHERE x.agent_id = a.id AND x.status = 'RUNNING') AS active
       FROM agents a
       JOIN agent_configs c ON c.agent_id = a.id
       LEFT JOIN LATERAL (
         SELECT phase, title, progress FROM agent_tasks WHERE agent_id = a.id AND status = 'RUNNING' ORDER BY started_at DESC NULLS LAST LIMIT 1
       ) t ON TRUE
      ORDER BY a.sort_order`,
  );
  return rows.map((r) => {
    let status: AgentStatus = "IDLE";
    if (!r.enabled) status = "OFFLINE";
    else if (r.phase) status = r.phase as AgentStatus;
    else if (Date.now() - new Date(r.last_status_at).getTime() < 10_000 && ["SUCCESS", "ERROR"].includes(r.last_status)) status = r.last_status as AgentStatus;
    return {
      id: r.id, name: r.name, role: r.role, enabled: r.enabled, status, taskTitle: r.title, progress: r.progress ?? 0,
      activeTasks: Number(r.active), provider: r.provider, model: r.model, connection: r.connection_status,
    };
  });
}
