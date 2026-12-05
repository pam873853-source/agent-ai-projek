import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { one } from "@/lib/db";
import { sha256 } from "@/lib/security/crypto";

/**
 * Upload storage. Default driver stores bytes in PostgreSQL (works on Vercel, which has no persistent disk).
 * If STORAGE_PATH is set (VPS / local), bytes are written to disk under a random, server-generated name.
 */
export async function saveUpload(input: {
  userId: string; conversationId?: string | null; filename: string; mimeType: string; kind: "ZIP" | "IMAGE" | "CODE" | "LOG"; data: Buffer;
}) {
  const hash = sha256(input.data);
  const dir = process.env.STORAGE_PATH?.trim();
  let storagePath: string | null = null;
  if (dir) {
    const rel = path.join(input.userId, `${Date.now()}-${hash.slice(0, 16)}`);
    const abs = path.resolve(dir, rel);
    if (!abs.startsWith(path.resolve(dir))) throw new Error("invalid storage path");
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, input.data);
    storagePath = rel;
  }
  return (await one<{ id: string }>(
    `INSERT INTO uploaded_files (user_id, conversation_id, filename, mime_type, kind, size, storage, data, storage_path, sha256)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [input.userId, input.conversationId ?? null, input.filename.slice(0, 200), input.mimeType, input.kind, input.data.byteLength,
      dir ? "FS" : "DB", dir ? null : input.data, storagePath, hash],
  ))!;
}

export async function loadUpload(id: string, userId: string) {
  const row = await one<{ id: string; filename: string; mime_type: string; kind: string; size: number; storage: string; data: Buffer | null; storage_path: string | null; project_id: string | null }>(
    `SELECT id, filename, mime_type, kind, size, storage, data, storage_path, project_id FROM uploaded_files WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  if (!row) return null;
  let data = row.data;
  if (row.storage === "FS" && row.storage_path && process.env.STORAGE_PATH) {
    data = await readFile(path.resolve(process.env.STORAGE_PATH, row.storage_path)).catch(() => null);
  }
  return { ...row, data };
}
