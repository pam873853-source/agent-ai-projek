import { route, json } from "@/lib/api";
import { listAgentConfigs } from "@/agents/registry";
import { getLiveAgents } from "@/lib/live-status";
import { providerStatuses } from "@/lib/ai-providers/keys";
import { query } from "@/lib/db";

export const GET = route(async () => {
  const [configs, live, providers, stats, agentsRows] = await Promise.all([
    listAgentConfigs(), getLiveAgents(), providerStatuses(),
    query<{ agent_id: string; completed: number; failed: number }>(`SELECT agent_id, count(*) FILTER (WHERE status='COMPLETED')::int AS completed, count(*) FILTER (WHERE status='FAILED')::int AS failed FROM agent_tasks GROUP BY agent_id`),
    query<{ id: string; description: string; personality: string; skills: string[] }>(`SELECT id, description, personality, skills FROM agents`),
  ]);
  const pmap = new Map(providers.map((p) => [p.provider, p.configured]));
  return json({
    agents: configs.map((c) => {
      const l = live.find((x) => x.id === c.id)!;
      const s = stats.find((x) => x.agent_id === c.id);
      const a = agentsRows.find((x) => x.id === c.id)!;
      const keyReady = pmap.get(c.provider) || (c.fallbackProvider ? pmap.get(c.fallbackProvider) : false);
      return {
        id: c.id, name: c.name, role: c.role, enabled: c.enabled, provider: c.provider, model: c.model,
        fallbackProvider: c.fallbackProvider, fallbackModel: c.fallbackModel,
        connection: keyReady ? c.connectionStatus : "NOT_CONFIGURED", status: l.status, taskTitle: l.taskTitle, progress: l.progress,
        completed: s?.completed ?? 0, failed: s?.failed ?? 0, description: a.description, personality: a.personality, skills: a.skills,
      };
    }),
  });
});
