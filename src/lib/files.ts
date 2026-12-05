import "server-only";
import { query } from "@/lib/db";
import type { AgentId } from "@/config/agents";
import { HttpError } from "@/lib/errors";

const MAX_FILE_CHARS = 1_000_000;

/** Normalizes a project-relative path and rejects traversal / absolute paths (ZIP-slip safe). */
export function safeRelativePath(raw: string): string | null {
  if (!raw || raw.includes("\0")) return null;
  let p = raw.replace(/\\/g, "/").trim();
  if (/^[a-zA-Z]:/.test(p) || p.startsWith("/") || p.startsWith("~")) return null;
  const parts: string[] = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") return null;
    if (seg.length > 120) return null;
    parts.push(seg);
  }
  p = parts.join("/");
  if (!p || p.length > 300) return null;
  return p;
}

export function assertSafePath(raw: string) {
  const p = safeRelativePath(raw);
  if (!p) throw new HttpError(400, `Path tidak valid: ${raw}`);
  return p;
}

export interface ParsedFile { path: string; content: string; language: string }

/** Extracts ```lang file=path ...``` blocks from agent output. */
export function parseFileBlocks(text: string): ParsedFile[] {
  const out = new Map<string, ParsedFile>();
  const re = /^(`{3,})([\w+#.-]*)[ \t]+(?:file|path|filename)=["']?([^\s"'`]+)["']?[^\n]*\n([\s\S]*?)^\1[ \t]*$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const path = safeRelativePath(m[3]);
    if (!path) continue;
    out.set(path, { path, content: m[4].replace(/\n$/, "") + "\n", language: m[2] || "" });
  }
  return [...out.values()];
}

export async function upsertProjectFiles(projectId: string, files: { path: string; content: string }[], agentId: AgentId | null) {
  for (const f of files) {
    const content = f.content.slice(0, MAX_FILE_CHARS);
    await query(
      `INSERT INTO project_files (project_id, path, content, size, updated_by_agent) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (project_id, path) DO UPDATE SET content=EXCLUDED.content, size=EXCLUDED.size, updated_by_agent=EXCLUDED.updated_by_agent, is_binary=FALSE, updated_at=now()`,
      [projectId, f.path, content, Buffer.byteLength(content), agentId],
    );
  }
  if (files.length) await query(`UPDATE projects SET updated_at = now() WHERE id = $1`, [projectId]);
}

export async function listProjectFiles(projectId: string) {
  return query<{ path: string; size: number; is_binary: boolean; updated_by_agent: string | null; updated_at: Date }>(
    `SELECT path, size, is_binary, updated_by_agent, updated_at FROM project_files WHERE project_id = $1 ORDER BY path`,
    [projectId],
  );
}

export async function readProjectFiles(projectId: string) {
  return query<{ path: string; content: string; is_binary: boolean; size: number }>(
    `SELECT path, content, is_binary, size FROM project_files WHERE project_id = $1 ORDER BY path`,
    [projectId],
  );
}

export function treeString(paths: string[], root = "project") {
  const lines = [`${root}/`];
  for (const p of paths.slice(0, 400)) lines.push(`  ${p}`);
  if (paths.length > 400) lines.push(`  … (${paths.length - 400} file lainnya)`);
  return lines.join("\n");
}
