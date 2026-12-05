import { route, json, readJson } from "@/lib/api";
import { query } from "@/lib/db";
import { clientInfo } from "@/lib/auth";
import { providerStatuses } from "@/lib/ai-providers/keys";
import { encryptSecret, keyHint } from "@/lib/security/crypto";
import { adminLog } from "@/lib/system";
import { providerKeySchema } from "@/lib/validation/schemas";
import { PROVIDER_META } from "@/config/providers";

export const GET = route(async () => {
  const statuses = await providerStatuses();
  return json({ providers: statuses.map((s) => ({ ...s, ...PROVIDER_META[s.provider] })) });
}, { admin: true });

/** Saves (AES-256-GCM encrypted) or removes a provider-level API key. The key is never sent back to the browser. */
export const PUT = route(async (req, { user }) => {
  const { provider, apiKey } = providerKeySchema.parse(await readJson(req));
  if (apiKey) {
    await query(
      `INSERT INTO provider_credentials (provider, encrypted_key, key_hint, updated_by) VALUES ($1,$2,$3,$4)
       ON CONFLICT (provider) DO UPDATE SET encrypted_key = EXCLUDED.encrypted_key, key_hint = EXCLUDED.key_hint, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [provider, encryptSecret(apiKey), keyHint(apiKey), user.id],
    );
  } else {
    await query(`DELETE FROM provider_credentials WHERE provider = $1`, [provider]);
  }
  await query(`UPDATE agent_configs SET connection_status = 'UNKNOWN' WHERE provider = $1 OR fallback_provider = $1`, [provider]);
  await adminLog(user.id, apiKey ? "provider.key.set" : "provider.key.remove", provider, {}, (await clientInfo()).ip);
  return json({ ok: true });
}, { admin: true });
