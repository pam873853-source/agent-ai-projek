import { route, json } from "@/lib/api";
import { getUsageSnapshot } from "@/lib/usage-stats";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, { user }) => json(await getUsageSnapshot(user), { headers: { "cache-control": "no-store" } }));
