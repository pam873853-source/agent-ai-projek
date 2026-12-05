import "server-only";
import { PROVIDER_META, PROVIDERS, type ProviderId } from "@/config/providers";
import { one, query } from "@/lib/db";
import { decryptSecret } from "@/lib/security/crypto";

/**
 * Resolves the API key for a provider — server-side only.
 * Order: encrypted key saved by admin (provider_credentials) → environment variable.
 * Keys are per PROVIDER (e.g. ANTHROPIC_API_KEY), shared by every agent that uses that provider.
 */
export async function getProviderKey(provider: ProviderId): Promise<string | null> {
  try {
    const row = await one<{ encrypted_key: string }>(`SELECT encrypted_key FROM provider_credentials WHERE provider = $1`, [provider]);
    if (row) return decryptSecret(row.encrypted_key);
  } catch (e) {
    console.error(`[keys] cannot read stored key for ${provider}`, (e as Error).message);
  }
  const env = process.env[PROVIDER_META[provider].envKey]?.trim();
  return env || null;
}

export interface ProviderKeyStatus { provider: ProviderId; configured: boolean; source: "database" | "env" | null; hint: string | null }

export async function providerStatuses(): Promise<ProviderKeyStatus[]> {
  const rows = await query<{ provider: ProviderId; key_hint: string }>(`SELECT provider, key_hint FROM provider_credentials`);
  const db = new Map(rows.map((r) => [r.provider, r.key_hint]));
  return PROVIDERS.map((p) => {
    if (db.has(p)) return { provider: p, configured: true, source: "database", hint: db.get(p)! };
    const env = process.env[PROVIDER_META[p].envKey]?.trim();
    return { provider: p, configured: !!env, source: env ? "env" : null, hint: env ? `${env.slice(0, 3)}…${env.slice(-4)}` : null };
  });
}
