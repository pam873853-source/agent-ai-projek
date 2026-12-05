import "server-only";
import { query } from "@/lib/db";

export async function notify(userId: string, title: string, body = "", type = "INFO", link?: string) {
  await query(`INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1,$2,$3,$4,$5)`, [userId, type, title, body.slice(0, 1000), link ?? null]);
}

export async function notifyAll(title: string, body = "", type = "SYSTEM") {
  await query(`INSERT INTO notifications (user_id, type, title, body) SELECT id, $1, $2, $3 FROM users WHERE status = 'ACTIVE'`, [type, title, body]);
}
