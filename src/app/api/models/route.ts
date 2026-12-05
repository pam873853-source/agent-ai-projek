import { route, json } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { PROVIDER_META, PROVIDERS, type ProviderId } from "@/config/providers";
import { getProviderKey, providerStatuses } from "@/lib/ai-providers/keys";
import { listProviderModels } from "@/lib/ai-providers/models";
import { ProviderError } from "@/lib/ai-providers/types";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/models                    → daftar provider + status API key (tanpa membocorkan key)
 * GET /api/models?provider=openrouter → daftar model LIVE dari API provider tersebut
 *     &refresh=1                      → lewati cache 60 detik
 */
export const GET = route(async (req, { user }) => {
  const url = new URL(req.url);
  const provider = url.searchParams.get("provider");
  if (!provider) {
    const statuses = await providerStatuses();
    return json({ providers: statuses.map((s) => ({ id: s.provider, label: PROVIDER_META[s.provider].label, configured: s.configured })) });
  }
  if (!(PROVIDERS as readonly string[]).includes(provider)) throw new HttpError(400, "Provider tidak dikenal");
  await rateLimit(`models:${user.id}`, 30, 60);
  const key = await getProviderKey(provider as ProviderId);
  if (!key) throw new HttpError(400, `API key ${PROVIDER_META[provider as ProviderId].label} belum diatur. Isi di Admin Panel → API Configuration.`, "NOT_CONFIGURED");
  try {
    const r = await listProviderModels(provider as ProviderId, key, { refresh: url.searchParams.get("refresh") === "1" });
    return json({ provider, ...r, total: r.models.length, freeCount: r.models.filter((m) => m.free).length });
  } catch (e) {
    if (e instanceof ProviderError) throw new HttpError(502, `Gagal mengambil daftar model: ${e.message}`);
    throw e;
  }
});
