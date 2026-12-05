import { route, json } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route(async (req) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const users = await query(
    `SELECT u.id, u.username, u.email, u.name, u.role, u.status, u.must_change_password, u.last_login_at, u.created_at,
            (SELECT count(*)::int FROM agent_tasks t WHERE t.user_id = u.id) AS tasks,
            (SELECT count(*)::int FROM conversations c WHERE c.user_id = u.id) AS conversations,
            (SELECT count(*)::int FROM sessions s WHERE s.user_id = u.id AND s.expires_at > now()) AS sessions
       FROM users u WHERE ($1 = '' OR u.username ILIKE $2 OR u.email ILIKE $2 OR u.name ILIKE $2)
      ORDER BY u.created_at DESC LIMIT 200`, [q, like]);
  return json({ users });
}, { admin: true });
