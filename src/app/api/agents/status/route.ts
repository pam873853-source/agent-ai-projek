import { publicRoute, json } from "@/lib/api";
import { getLiveAgents } from "@/lib/live-status";
import { getSystemStatus } from "@/lib/system";

export const dynamic = "force-dynamic";

/** Public, read-only live status of the six workers (no secrets, no user data) — used by the landing 3D office. */
export const GET = publicRoute(async () => {
  try {
    const [agents, system] = await Promise.all([getLiveAgents(), getSystemStatus()]);
    return json({ system, agents: agents.map(({ id, name, role, enabled, status, progress, activeTasks }) => ({ id, name, role, enabled, status, progress, activeTasks })) });
  } catch {
    return json({ system: "OFFLINE", agents: [] });
  }
});
