import { z } from "zod";
import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { readProjectFiles } from "@/lib/files";
import { BRANCH_RE, ensureGithubTables, pushFiles, REPO_RE, requireGithub } from "@/lib/github";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

const schema = z.object({
  projectId: z.string().uuid(),
  repo: z.string().regex(REPO_RE, "Format repo harus owner/nama"),
  branch: z.string().regex(BRANCH_RE, "Nama branch tidak valid").optional().or(z.literal("")),
  message: z.string().trim().min(1).max(500).optional(),
});

/** Pushes all text files of a project to a GitHub repo as one commit. */
export const POST = route(async (req, { user }) => {
  await rateLimit(`github-push:${user.id}`, 20, 600);
  const d = schema.parse(await readJson(req));
  const acc = await requireGithub(user.id);
  await ensureGithubTables();
  const project = await one<{ id: string; name: string }>(`SELECT id, name FROM projects WHERE id = $1 AND user_id = $2`, [d.projectId, user.id]);
  if (!project) throw new HttpError(404, "Proyek tidak ditemukan");
  const files = (await readProjectFiles(project.id)).filter((f) => !f.is_binary).map((f) => ({ path: f.path, content: f.content }));
  if (!files.length) throw new HttpError(400, "Proyek belum berisi file");
  const r = await pushFiles(acc.token, { repo: d.repo, branch: d.branch || undefined, message: d.message || `Update dari AGENT AI: ${project.name}`, files });
  await query(`UPDATE projects SET github_repo = $2, github_branch = $3, updated_at = now() WHERE id = $1`, [project.id, d.repo, r.branch]);
  return json({ ok: true, files: files.length, ...r });
});
