import { z } from "zod";
import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { upsertProjectFiles } from "@/lib/files";
import { BRANCH_RE, ensureGithubTables, gh, REPO_RE, requireGithub } from "@/lib/github";
import { rateLimit } from "@/lib/security/rate-limit";
import { extractZipSafely, ZIP_LIMITS } from "@/lib/security/zip";

export const runtime = "nodejs";
export const maxDuration = 120;

const schema = z.object({ repo: z.string().regex(REPO_RE, "Format repo harus owner/nama"), branch: z.string().regex(BRANCH_RE).optional().or(z.literal("")) });

/** Imports a GitHub repo (zipball, safely extracted — never executed) as a new project so the AI team can work on it. */
export const POST = route(async (req, { user }) => {
  await rateLimit(`github-import:${user.id}`, 10, 600);
  const d = schema.parse(await readJson(req));
  const acc = await requireGithub(user.id);
  await ensureGithubTables();
  const info = await gh<{ default_branch: string; full_name: string; description: string | null }>(acc.token, `/repos/${d.repo}`);
  const branch = d.branch || info.default_branch;
  const res = await fetch(`https://api.github.com/repos/${info.full_name}/zipball/${encodeURIComponent(branch)}`, {
    headers: { authorization: `Bearer ${acc.token}`, accept: "application/vnd.github+json", "user-agent": "agent-ai-6-pekerja" },
    redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new HttpError(res.status === 404 ? 404 : 502, res.status === 404 ? "Branch/repo tidak ditemukan" : `Gagal mengunduh repo (HTTP ${res.status})`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > ZIP_LIMITS.maxTotalBytes) throw new HttpError(413, "Repo terlalu besar untuk diimpor");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > ZIP_LIMITS.maxTotalBytes) throw new HttpError(413, "Repo terlalu besar untuk diimpor");
  const { files, skipped } = await extractZipSafely(buf);
  if (!files.length) throw new HttpError(400, "Repo tidak berisi file teks/kode yang dapat dibaca");
  const p = await one<{ id: string }>(
    `INSERT INTO projects (user_id, name, description, source, github_repo, github_branch) VALUES ($1,$2,$3,'UPLOADED',$4,$5) RETURNING id`,
    [user.id, info.full_name.split("/")[1], `Diimpor dari GitHub ${info.full_name}@${branch}${info.description ? ` — ${info.description}` : ""}`.slice(0, 500), info.full_name, branch],
  );
  await upsertProjectFiles(p!.id, files, null);
  await query(`UPDATE projects SET updated_at = now() WHERE id = $1`, [p!.id]);
  return json({ project: { id: p!.id, name: info.full_name.split("/")[1], files: files.length, skipped: skipped.length, branch } }, 201);
});
