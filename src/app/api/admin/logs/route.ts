import { route, json } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route(async () => {
  const [admin, taskErrors] = await Promise.all([
    query(`SELECT l.id, l.action, l.target, l.details, l.ip, l.created_at, u.username FROM admin_logs l LEFT JOIN users u ON u.id = l.admin_id ORDER BY l.id DESC LIMIT 100`),
    query(`SELECT l.id, l.agent_id, l.level, l.message, l.created_at, u.username FROM task_logs l LEFT JOIN users u ON u.id = l.user_id WHERE l.level IN ('ERROR','WARN') ORDER BY l.id DESC LIMIT 100`),
  ]);
  return json({ admin, taskErrors });
}, { admin: true });
