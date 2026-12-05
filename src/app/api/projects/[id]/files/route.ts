import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { assertSafePath, upsertProjectFiles } from "@/lib/files";
import { fileWriteSchema } from "@/lib/validation/schemas";
import { ownProject } from "@/lib/projects";

export const GET = route<{ id: string }>(async (req, { user, params }) => {
  await ownProject(params.id, user.id);
  const path = assertSafePath(new URL(req.url).searchParams.get("path") ?? "");
  const f = await one(`SELECT path, content, size, is_binary, updated_by_agent, updated_at FROM project_files WHERE project_id = $1 AND path = $2`, [params.id, path]);
  if (!f) throw new HttpError(404, "File tidak ditemukan");
  return json({ file: f });
});

export const PUT = route<{ id: string }>(async (req, { user, params }) => {
  await ownProject(params.id, user.id);
  const data = fileWriteSchema.parse(await readJson(req));
  const path = assertSafePath(data.path);
  await upsertProjectFiles(params.id, [{ path, content: data.content }], null);
  return json({ ok: true, path });
});

export const DELETE = route<{ id: string }>(async (req, { user, params }) => {
  await ownProject(params.id, user.id);
  const path = assertSafePath(new URL(req.url).searchParams.get("path") ?? "");
  // deleting a folder removes everything below it
  await query(`DELETE FROM project_files WHERE project_id = $1 AND (path = $2 OR path LIKE $3)`, [params.id, path, `${path.replace(/[%_]/g, "\\$&")}/%`]);
  return json({ ok: true });
});
