import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { projectSchema } from "@/lib/validation/schemas";

export const GET = route(async (_req, { user }) => {
  const rows = await query(
    `SELECT p.id, p.name, p.description, p.source, p.created_at, p.updated_at,
            (SELECT count(*)::int FROM project_files f WHERE f.project_id = p.id) AS file_count,
            (SELECT coalesce(sum(size),0)::int FROM project_files f WHERE f.project_id = p.id) AS total_size
       FROM projects p WHERE p.user_id = $1 ORDER BY p.updated_at DESC`, [user.id]);
  return json({ projects: rows });
});

export const POST = route(async (req, { user }) => {
  const data = projectSchema.parse(await readJson(req));
  const p = await one(`INSERT INTO projects (user_id, name, description, source) VALUES ($1,$2,$3,'MANUAL') RETURNING id, name`, [user.id, data.name, data.description ?? ""]);
  return json({ project: p }, 201);
});
