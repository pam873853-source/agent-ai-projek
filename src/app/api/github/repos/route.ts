import { route, json } from "@/lib/api";
import { gh, requireGithub } from "@/lib/github";

export const runtime = "nodejs";

interface Repo { id: number; full_name: string; name: string; private: boolean; html_url: string; description: string | null; default_branch: string; updated_at: string; language: string | null; stargazers_count: number; permissions?: { push?: boolean }; fork: boolean }

/** Repositories the user owns / collaborates on (most recently updated first). */
export const GET = route(async (req, { user }) => {
  const acc = await requireGithub(user.id);
  const page = Math.max(1, Math.min(10, Number(new URL(req.url).searchParams.get("page") ?? 1) || 1));
  const repos = await gh<Repo[]>(acc.token, `/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`);
  return json({
    repos: repos.map((r) => ({ id: r.id, fullName: r.full_name, name: r.name, private: r.private, url: r.html_url, description: r.description, defaultBranch: r.default_branch, updatedAt: r.updated_at, language: r.language, stars: r.stargazers_count, canPush: r.permissions?.push ?? false, fork: r.fork })),
    hasMore: repos.length === 100,
  });
});

/** Create a new repository on the user's account. */
export const POST = route(async (req, { user }) => {
  const acc = await requireGithub(user.id);
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(name)) return json({ error: "Nama repo hanya boleh huruf, angka, - _ ." }, 400);
  const r = await gh<{ full_name: string; html_url: string; default_branch: string }>(acc.token, "/user/repos", {
    method: "POST", json: { name, private: body.private !== false, description: String(body.description ?? "").slice(0, 300), auto_init: true },
  });
  return json({ repo: { fullName: r.full_name, url: r.html_url, defaultBranch: r.default_branch } }, 201);
});
