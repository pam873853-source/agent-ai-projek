import { route, json } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route(async (req, { user }) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return json({ results: [] });
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const [convs, projects, tasks] = await Promise.all([
    query(`SELECT id, title FROM conversations WHERE user_id = $1 AND title ILIKE $2 ORDER BY updated_at DESC LIMIT 5`, [user.id, like]),
    query(`SELECT id, name FROM projects WHERE user_id = $1 AND name ILIKE $2 ORDER BY updated_at DESC LIMIT 5`, [user.id, like]),
    query(`SELECT id, title, agent_id FROM agent_tasks WHERE user_id = $1 AND title ILIKE $2 ORDER BY created_at DESC LIMIT 5`, [user.id, like]),
  ]);
  return json({
    results: [
      ...convs.map((c) => ({ type: "Percakapan", label: c.title, href: `/workspace?c=${c.id}` })),
      ...projects.map((p) => ({ type: "Proyek", label: p.name, href: `/files?project=${p.id}` })),
      ...tasks.map((t) => ({ type: `Tugas ${String(t.agent_id).toUpperCase()}`, label: t.title, href: `/history?task=${t.id}` })),
    ],
  });
});
