import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { clientInfo } from "@/lib/auth";
import { adminLog, getSetting, setSetting, type SystemStatus } from "@/lib/system";
import { notifyAll } from "@/lib/notifications";
import { z } from "zod";

const schema = z.object({
  status: z.enum(["ONLINE", "MAINTENANCE", "OFFLINE"]).optional(),
  maintenanceMessage: z.string().max(500).optional(),
  landing: z.object({ heroTitle: z.string().min(1).max(120), heroDescription: z.string().min(1).max(400), showOffice: z.boolean() }).optional(),
  agentSettings: z.object({ autoMode: z.boolean(), maxFixCycles: z.number().int().min(0).max(3), allowRegistration: z.boolean() }).optional(),
  action: z.enum(["cleanup-sessions", "cleanup-rate-limits", "reap-tasks"]).optional(),
});

export const GET = route(async () => {
  const t = Date.now();
  const version = await one<{ v: string }>(`SELECT version() AS v`);
  const latency = Date.now() - t;
  const [status, message, landing, agentSettings, tables, size] = await Promise.all([
    getSetting<SystemStatus>("system_status", "ONLINE"), getSetting<string>("maintenance_message", ""),
    getSetting("landing", {}), getSetting("agent_settings", {}),
    query(`SELECT relname AS table, n_live_tup::int AS rows FROM pg_stat_user_tables ORDER BY relname`),
    one<{ size: string }>(`SELECT pg_size_pretty(pg_database_size(current_database())) AS size`),
  ]);
  return json({ status, maintenanceMessage: message, landing, agentSettings, database: { latency, version: version?.v, tables, size: size?.size } });
}, { admin: true });

/** Maintenance / online / offline switch — persisted in Neon and enforced by every protected API route. */
export const PATCH = route(async (req, { user }) => {
  const d = schema.parse(await readJson(req));
  const { ip } = await clientInfo();
  if (d.status) {
    const prev = await getSetting<SystemStatus>("system_status", "ONLINE");
    await setSetting("system_status", d.status, user.id);
    await adminLog(user.id, "system.status", d.status, { from: prev }, ip);
    if (prev !== d.status) await notifyAll(d.status === "ONLINE" ? "Sistem kembali online" : `Sistem ${d.status}`, d.status === "ONLINE" ? "Semua fitur dapat digunakan kembali." : "Workspace sementara tidak dapat digunakan.");
  }
  if (d.maintenanceMessage !== undefined) await setSetting("maintenance_message", d.maintenanceMessage, user.id);
  if (d.landing) { await setSetting("landing", d.landing, user.id); await adminLog(user.id, "system.landing", null, d.landing, ip); }
  if (d.agentSettings) { await setSetting("agent_settings", d.agentSettings, user.id); await adminLog(user.id, "system.agent_settings", null, d.agentSettings, ip); }
  if (d.action === "cleanup-sessions") await query(`DELETE FROM sessions WHERE expires_at < now()`);
  if (d.action === "cleanup-rate-limits") await query(`DELETE FROM rate_limits WHERE reset_at < now()`);
  if (d.action === "reap-tasks") await query(`UPDATE agent_tasks SET status='FAILED', phase='ERROR', error='Dihentikan admin', completed_at=now() WHERE status IN ('RUNNING','QUEUED') AND created_at < now() - interval '5 minutes'`);
  if (d.action) await adminLog(user.id, `system.${d.action}`, null, {}, ip);
  return json({ ok: true });
}, { admin: true });
