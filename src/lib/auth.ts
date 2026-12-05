import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { hash, verify } from "@node-rs/argon2";
import { one, query } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/security/crypto";
import { HttpError } from "@/lib/errors";

export const SESSION_COOKIE = "agentai_session";
const SESSION_DAYS = 30;

export type Role = "USER" | "ADMIN";
export interface SessionUser {
  id: string;
  email: string | null;
  username: string;
  name: string;
  role: Role;
  status: "ACTIVE" | "BLOCKED";
  mustChangePassword: boolean;
  sessionId: string;
  createdAt: string;
}

// Argon2id (algorithm: 2) with OWASP-recommended parameters
const ARGON = { algorithm: 2 as const, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(password: string) {
  return hash(password, ARGON);
}

export async function verifyPassword(passwordHash: string, password: string) {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

export async function clientInfo() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return { ip, userAgent: (h.get("user-agent") ?? "").slice(0, 300) };
}

export async function createSession(userId: string) {
  const token = randomToken(32);
  const { ip, userAgent } = await clientInfo();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await query(
    `INSERT INTO sessions (user_id, token_hash, ip, user_agent, expires_at) VALUES ($1, $2, $3, $4, $5)`,
    [userId, sha256(token), ip, userAgent, expires],
  );
  await query(`UPDATE users SET last_login_at = now() WHERE id = $1`, [userId]);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)]);
  jar.delete(SESSION_COOKIE);
}

/** Resolves the current user from the HTTP-only session cookie (validated against the DB). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await one<{
    session_id: string; last_seen_at: Date; id: string; email: string | null; username: string; name: string;
    role: Role; status: "ACTIVE" | "BLOCKED"; must_change_password: boolean; created_at: Date;
  }>(
    `SELECT s.id AS session_id, s.last_seen_at, u.id, u.email, u.username, u.name, u.role, u.status, u.must_change_password, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  if (!row || row.status === "BLOCKED") return null;
  if (Date.now() - new Date(row.last_seen_at).getTime() > 5 * 60_000) {
    query(`UPDATE sessions SET last_seen_at = now() WHERE id = $1`, [row.session_id]).catch(() => {});
  }
  return {
    id: row.id, email: row.email, username: row.username, name: row.name, role: row.role, status: row.status,
    mustChangePassword: row.must_change_password, sessionId: row.session_id, createdAt: new Date(row.created_at).toISOString(),
  };
});

export async function requireUser(opts: { allowPasswordChange?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Silakan login terlebih dahulu", "UNAUTHENTICATED");
  if (user.mustChangePassword && !opts.allowPasswordChange) {
    throw new HttpError(403, "Anda wajib mengganti password terlebih dahulu", "PASSWORD_CHANGE_REQUIRED");
  }
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") throw new HttpError(403, "Akses khusus admin", "FORBIDDEN");
  return user;
}

/** Lazily creates the bootstrap admin from env on first admin login attempt (if not created by db:push). */
export async function ensureBootstrapAdmin(identifier: string) {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_INITIAL_PASSWORD;
  if (!username || !password || identifier.trim().toLowerCase() !== username.toLowerCase()) return;
  const exists = await one(`SELECT id FROM users WHERE lower(username) = lower($1)`, [username]);
  if (exists) return;
  await query(
    `INSERT INTO users (username, name, password_hash, role, must_change_password) VALUES ($1, $1, $2, 'ADMIN', $3)
     ON CONFLICT DO NOTHING`,
    [username, await hashPassword(password), process.env.ADMIN_REQUIRE_PASSWORD_CHANGE === "true"],
  );
}
