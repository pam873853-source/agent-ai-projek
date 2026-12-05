import { route, json } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route(async (_req, { user }) => {
  const rows = await query(
    `SELECT c.id, c.title, c.mode, c.project_id, c.updated_at, (SELECT count(*)::int FROM messages m WHERE m.conversation_id = c.id) AS message_count
       FROM conversations c WHERE c.user_id = $1 ORDER BY c.updated_at DESC LIMIT 100`, [user.id]);
  return json({ conversations: rows });
});
