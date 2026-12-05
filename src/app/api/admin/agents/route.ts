import { route, json } from "@/lib/api";
import { DEFAULT_PROMPTS, listAgentConfigs } from "@/agents/registry";
import { providerStatuses } from "@/lib/ai-providers/keys";

export const GET = route(async () => {
  const [agents, providers] = await Promise.all([listAgentConfigs(), providerStatuses()]);
  return json({ agents: agents.map((a) => ({ ...a, defaultPrompt: DEFAULT_PROMPTS[a.id] })), providers });
}, { admin: true });
