import { route, json, readJson } from "@/lib/api";
import { query } from "@/lib/db";
import { clientInfo } from "@/lib/auth";
import { adminLog } from "@/lib/system";
import { agentConfigSchema, agentIdSchema } from "@/lib/validation/schemas";

export const PATCH = route<{ id: string }>(async (req, { user, params }) => {
  const id = agentIdSchema.parse(params.id);
  const d = agentConfigSchema.parse(await readJson(req));
  if (d.name !== undefined || d.enabled !== undefined) {
    await query(`UPDATE agents SET name = COALESCE($2, name), enabled = COALESCE($3, enabled), updated_at = now() WHERE id = $1`, [id, d.name?.toUpperCase() ?? null, d.enabled ?? null]);
  }
  await query(
    `UPDATE agent_configs SET
       provider = COALESCE($2, provider), model = COALESCE($3, model), temperature = COALESCE($4, temperature),
       max_tokens = COALESCE($5, max_tokens), timeout_ms = COALESCE($6, timeout_ms),
       system_prompt = CASE WHEN $7::boolean THEN $8 ELSE system_prompt END,
       fallback_provider = CASE WHEN $9::boolean THEN $10 ELSE fallback_provider END,
       fallback_model = CASE WHEN $11::boolean THEN $12 ELSE fallback_model END,
       connection_status = CASE WHEN $2 IS NOT NULL OR $3 IS NOT NULL THEN 'UNKNOWN' ELSE connection_status END,
       updated_at = now()
     WHERE agent_id = $1`,
    [id, d.provider ?? null, d.model ?? null, d.temperature ?? null, d.maxTokens ?? null, d.timeoutMs ?? null,
      d.systemPrompt !== undefined, d.systemPrompt?.trim() ? d.systemPrompt : null,
      d.fallbackProvider !== undefined, d.fallbackProvider ?? null, d.fallbackModel !== undefined, d.fallbackModel?.trim() || null],
  );
  await adminLog(user.id, "agent.update", id, { ...d, systemPrompt: d.systemPrompt !== undefined ? "(changed)" : undefined }, (await clientInfo()).ip);
  return json({ ok: true });
}, { admin: true });
