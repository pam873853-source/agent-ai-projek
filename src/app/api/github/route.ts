import { route, json } from "@/lib/api";
import { query } from "@/lib/db";
import { ensureGithubTables, getGithubAccount, githubConfig } from "@/lib/github";

export const runtime = "nodejs";

/** Connection status of the current user's GitHub account. */
export const GET = route(async (_req, { user }) => {
  const cfg = githubConfig();
  const acc = await getGithubAccount(user.id).catch(() => null);
  await ensureGithubTables();
  const projects = await query<{ id: string; name: string; file_count: number; github_repo: string | null; github_branch: string | null; updated_at: Date }>(
    `SELECT p.id, p.name, p.github_repo, p.github_branch, p.updated_at, (SELECT count(*)::int FROM project_files f WHERE f.project_id = p.id) AS file_count
       FROM projects p WHERE p.user_id = $1 ORDER BY p.updated_at DESC LIMIT 200`, [user.id]);
  return json({
    projects,
    configured: cfg.configured,
    callbackUrl: cfg.callbackUrl,
    account: acc ? { login: acc.login, name: acc.name, avatarUrl: acc.avatar_url, email: acc.email, scope: acc.scope, connectedAt: acc.connected_at, canPush: /(^|[ ,])repo($|[ ,])/.test(acc.scope) } : null,
  });
});

/** Disconnect: deletes the stored (encrypted) token. */
export const DELETE = route(async (_req, { user }) => {
  await query(`DELETE FROM github_accounts WHERE user_id = $1`, [user.id]);
  return json({ ok: true });
});
