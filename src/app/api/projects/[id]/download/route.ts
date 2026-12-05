import JSZip from "jszip";
import { route } from "@/lib/api";
import { readProjectFiles } from "@/lib/files";
import { ownProject } from "@/lib/projects";

export const runtime = "nodejs";

export const GET = route<{ id: string }>(async (_req, { user, params }) => {
  const project = await ownProject(params.id, user.id);
  const files = await readProjectFiles(params.id);
  const zip = new JSZip();
  const root = project.name.replace(/[^a-zA-Z0-9._-]/g, "-") || "project";
  for (const f of files) zip.file(`${root}/${f.path}`, f.is_binary ? Buffer.from(f.content, "base64") : f.content);
  const buf = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return new Response(buf as unknown as BodyInit, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${root}.zip"`, "cache-control": "no-store" },
  });
});
