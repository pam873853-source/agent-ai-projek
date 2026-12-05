import { publicRoute, json } from "@/lib/api";
import { getSetting, getSystemStatus } from "@/lib/system";

export const dynamic = "force-dynamic";

export const GET = publicRoute(async () => {
  const status = await getSystemStatus();
  const message = status === "OFFLINE" ? "" : await getSetting<string>("maintenance_message", "").catch(() => "");
  return json({ status, message, time: new Date().toISOString() });
});
