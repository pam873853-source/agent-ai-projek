import "server-only";
import { baseUrl } from "@/config/site";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";

/**
 * GitHub OAuth App integration (login + account connection + repo import/push).
 * Setup: GitHub → Settings → Developer settings → OAuth Apps → New OAuth App
 *   Homepage URL:      APP_URL
 *   Callback URL:      APP_URL/api/auth/github/callback
 * then set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.
 */
export const GITHUB_SCOPES = "read:user user:email repo";
export const GITHUB_STATE_COOKIE = "agentai_gh_oauth";

export function githubConfig() {
  const clientId = process.env.GITHUB_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() ?? "";
  return { clientId, clientSecret, configured: !!(clientId && clientSecret), callbackUrl: `${baseUrl()}/api/auth/github/callback` };
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS github_accounts (
  user_id       UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  github_id     BIGINT NOT NULL UNIQUE,
  login         TEXT NOT NULL,
  name          TEXT,
  avatar_url    TEXT,
  email         TEXT,
  access_token  TEXT NOT NULL,
  scope         TEXT NOT NULL DEFAULT '',
  connected_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS github_repo TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS github_branch TEXT;`;

declare global {
  // eslint-disable-next-line no-var
  var __agentAiGithubTable: Promise<void> | undefined;
}

/** Self-healing migration (works even if `npm run db:push` was not re-run). */
export function ensureGithubTables(): Promise<void> {
  if (!globalThis.__agentAiGithubTable) {
    globalThis.__agentAiGithubTable = query(SCHEMA_SQL).then(() => undefined).catch((e) => {
      globalThis.__agentAiGithubTable = undefined;
      throw e;
    });
  }
  return globalThis.__agentAiGithubTable;
}

export interface GithubUser { id: number; login: string; name: string | null; avatar_url: string; html_url: string; email: string | null }

/** Authenticated call to api.github.com. Throws HttpError with GitHub's message on failure. */
export async function gh<T = any>(token: string, path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(path.startsWith("http") ? path : `https://api.github.com${path}`, {
    ...rest,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      "user-agent": "agent-ai-6-pekerja",
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...(rest.headers ?? {}),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
    signal: rest.signal ?? AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as any);
    const msg = body?.message ?? `HTTP ${res.status}`;
    const detail = Array.isArray(body?.errors) ? body.errors.map((e: any) => e.message ?? e.code).filter(Boolean).join(", ") : "";
    if (res.status === 401) throw new HttpError(401, "Token GitHub tidak valid/kedaluwarsa. Hubungkan ulang akun GitHub Anda.", "GITHUB_REAUTH");
    throw new HttpError(res.status === 404 ? 404 : res.status === 422 || res.status === 409 ? res.status : 502, `GitHub: ${msg}${detail ? ` (${detail})` : ""}`, "GITHUB");
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function exchangeCode(code: string) {
  const cfg = githubConfig();
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code, redirect_uri: cfg.callbackUrl }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const d = await res.json().catch(() => ({}) as any);
  if (!d.access_token) throw new Error(d.error_description ?? d.error ?? "Gagal menukar kode OAuth GitHub");
  return { token: d.access_token as string, scope: (d.scope as string) ?? "" };
}

export async function fetchGithubProfile(token: string): Promise<GithubUser & { verifiedEmail: string | null }> {
  const u = await gh<GithubUser>(token, "/user");
  let verifiedEmail: string | null = null;
  try {
    const emails = await gh<{ email: string; primary: boolean; verified: boolean }[]>(token, "/user/emails");
    verifiedEmail = emails.find((e) => e.primary && e.verified)?.email ?? emails.find((e) => e.verified)?.email ?? null;
  } catch { /* scope may be missing */ }
  return { ...u, verifiedEmail };
}

export async function saveGithubAccount(userId: string, p: GithubUser & { verifiedEmail: string | null }, token: string, scope: string) {
  await ensureGithubTables();
  await query(
    `INSERT INTO github_accounts (user_id, github_id, login, name, avatar_url, email, access_token, scope)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (user_id) DO UPDATE SET github_id=EXCLUDED.github_id, login=EXCLUDED.login, name=EXCLUDED.name, avatar_url=EXCLUDED.avatar_url,
       email=EXCLUDED.email, access_token=EXCLUDED.access_token, scope=EXCLUDED.scope, updated_at=now()`,
    [userId, p.id, p.login, p.name, p.avatar_url, p.verifiedEmail, encryptSecret(token), scope],
  );
}

export async function getGithubAccount(userId: string) {
  await ensureGithubTables();
  const row = await one<{ github_id: string; login: string; name: string | null; avatar_url: string | null; email: string | null; access_token: string; scope: string; connected_at: Date }>(
    `SELECT github_id, login, name, avatar_url, email, access_token, scope, connected_at FROM github_accounts WHERE user_id = $1`, [userId]);
  if (!row) return null;
  return { ...row, token: decryptSecret(row.access_token) };
}

export async function requireGithub(userId: string) {
  const acc = await getGithubAccount(userId);
  if (!acc) throw new HttpError(400, "Akun GitHub belum terhubung. Buka menu GitHub lalu klik Hubungkan.", "GITHUB_NOT_CONNECTED");
  return acc;
}

export const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
export const BRANCH_RE = /^(?!\/|.*\/\/|.*\.\.|.*@\{)[A-Za-z0-9._\/-]{1,200}(?<![./])$/;

/**
 * Commits project files to a repo branch in ONE commit via the Git Data API (inline tree contents).
 * Files not in the project are kept (base_tree). Creates the branch if it doesn't exist; handles empty repos.
 */
export async function pushFiles(token: string, o: { repo: string; branch?: string; message: string; files: { path: string; content: string }[] }) {
  const info = await gh<{ default_branch: string; permissions?: { push?: boolean }; html_url: string }>(token, `/repos/${o.repo}`);
  if (info.permissions && !info.permissions.push) throw new HttpError(403, `Anda tidak punya izin push ke ${o.repo}`);
  const branch = o.branch?.trim() || info.default_branch;
  const enc = (b: string) => b.split("/").map(encodeURIComponent).join("/");

  const getRef = async (b: string) => {
    try { return (await gh<{ object: { sha: string } }>(token, `/repos/${o.repo}/git/ref/heads/${enc(b)}`)).object.sha; }
    catch (e) { if (e instanceof HttpError && (e.status === 404 || e.status === 409)) return null; throw e; }
  };

  let parent = await getRef(branch);
  let createRef = false;
  if (!parent) {
    parent = await getRef(info.default_branch);
    if (!parent) {
      // empty repository: the Git Data API needs at least one commit → create it with the contents API
      const first = o.files.find((f) => /^readme\.md$/i.test(f.path)) ?? o.files[0];
      await gh(token, `/repos/${o.repo}/contents/${enc(first.path)}`, { method: "PUT", json: { message: o.message, content: Buffer.from(first.content).toString("base64"), branch } });
      parent = await getRef(branch);
      if (!parent) throw new HttpError(502, "Gagal membuat commit awal di repo kosong");
    } else createRef = true;
  }
  const base = await gh<{ tree: { sha: string } }>(token, `/repos/${o.repo}/git/commits/${parent}`);
  const tree = await gh<{ sha: string }>(token, `/repos/${o.repo}/git/trees`, {
    method: "POST",
    json: { base_tree: base.tree.sha, tree: o.files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })) },
    signal: AbortSignal.timeout(120_000),
  });
  const commit = await gh<{ sha: string; html_url: string }>(token, `/repos/${o.repo}/git/commits`, { method: "POST", json: { message: o.message, tree: tree.sha, parents: [parent] } });
  if (createRef) await gh(token, `/repos/${o.repo}/git/refs`, { method: "POST", json: { ref: `refs/heads/${branch}`, sha: commit.sha } });
  else await gh(token, `/repos/${o.repo}/git/refs/heads/${enc(branch)}`, { method: "PATCH", json: { sha: commit.sha, force: false } });
  return { branch, sha: commit.sha, url: `${info.html_url}/commit/${commit.sha}`, repoUrl: info.html_url };
}
