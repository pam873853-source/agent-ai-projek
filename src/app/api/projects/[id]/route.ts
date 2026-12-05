import { route, json, readJson } from "@/lib/api";
import { query } from "@/lib/db";
import { ownProject } from "@/lib/projects";
import { listProjectFiles } from "@/lib/files";
import { projectSchema } from "@/lib/validation/schemas";

export const GET = route<{ id: string }>(async (_req, { user, params }) => {
  const project = await ownProject(params.id, user.id);
  return json({ project, files: await listProjectFiles(params.id) });
});

export const PATCH = route<{ id: string }>(async (req, { user, params }) => {
  await ownProject(params.id, user.id);
  const data = projectSchema.parse(await readJson(req));
  await query(`UPDATE projects SET name = $2, description = COALESCE($3, description), updated_at = now() WHERE id = $1`, [params.id, data.name, data.description ?? null]);
  return json({ ok: true });
});

export const DELETE = route<{ id: string }>(async (_req, { user, params }) => {
  await ownProject(params.id, user.id);
  await query(`DELETE FROM projects WHERE id = $1`, [params.id]);
  return json({ ok: true });
});
