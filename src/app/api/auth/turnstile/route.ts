import { publicRoute, json } from "@/lib/api";
import { turnstileSiteKey } from "@/lib/security/turnstile";

export const dynamic = "force-dynamic";

/** Site key publik untuk widget Cloudflare Turnstile (null = nonaktif). */
export const GET = publicRoute(async () => json({ siteKey: turnstileSiteKey() }));
