import { route, json } from "@/lib/api";
import { query } from "@/lib/db";
import { getAgentConfig } from "@/agents/registry";
import { generate } from "@/lib/ai-providers";
import { getProviderKey } from "@/lib/ai-providers/keys";
import { agentIdSchema } from "@/lib/validation/schemas";
import { adminLog } from "@/lib/system";
import type { ProviderId } from "@/config/providers";

export const maxDuration = 60;

/** Test Connection: performs a real minimal API call to the agent's primary (and fallback) provider. */
export const POST = route<{ id: string }>(async (_req, { user, params }) => {
  const id = agentIdSchema.parse(params.id);
  const cfg = await getAgentConfig(id);
  const test = async (provider: ProviderId, model: string) => {
    const key = await getProviderKey(provider);
    if (!key) return { provider, model, status: "NOT_CONFIGURED" as const, latencyMs: 0, message: "API key belum diatur" };
    const t = Date.now();
    try {
      const r = await generate({ provider, model, apiKey: key, system: "You are a connectivity test.", messages: [{ role: "user", content: "Reply with: OK" }], temperature: 0, maxTokens: 64, timeoutMs: 30000 });
      await query(`INSERT INTO api_usage (user_id, agent_id, provider, model, input_tokens, output_tokens, latency_ms, success) VALUES ($1,$2,$3,$4,$5,$6,$7,true)`, [user.id, id, provider, model, r.inputTokens, r.outputTokens, Date.now() - t]);
      return { provider, model, status: "CONNECTED" as const, latencyMs: Date.now() - t, message: r.text.slice(0, 80) || "(respons kosong, koneksi OK)" };
    } catch (e) {
      const message = (e as Error).message.slice(0, 400);
      await query(`INSERT INTO api_usage (user_id, agent_id, provider, model, latency_ms, success, error) VALUES ($1,$2,$3,$4,$5,false,$6)`, [user.id, id, provider, model, Date.now() - t, message]);
      return { provider, model, status: "FAILED" as const, latencyMs: Date.now() - t, message };
    }
  };
  const primary = await test(cfg.provider, cfg.model);
  const fallback = cfg.fallbackProvider && cfg.fallbackModel ? await test(cfg.fallbackProvider, cfg.fallbackModel) : null;
  await query(`UPDATE agent_configs SET connection_status = $2, last_tested_at = now(), last_error = $3 WHERE agent_id = $1`, [
    id, primary.status, primary.status === "CONNECTED" ? null : primary.message,
  ]);
  await adminLog(user.id, "agent.test", id, { primary: primary.status, fallback: fallback?.status });
  return json({ primary, fallback });
}, { admin: true });
