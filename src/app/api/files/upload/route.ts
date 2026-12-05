import { route, json } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { extractZipSafely } from "@/lib/security/zip";
import { saveUpload } from "@/lib/storage";
import { upsertProjectFiles } from "@/lib/files";

export const runtime = "nodejs";
export const maxDuration = 60;

const IMAGE = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const CODE_EXT = /\.(m?[jt]sx?|cjs|json|html?|css|scss|py|php|rb|go|java|kt|c|cpp|cs|sql|md|txt|ya?ml|toml|xml|vue|svelte|sh|env\.example)$/i;

function sniff(buf: Buffer) {
  if (buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) || buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x05, 0x06]))) return "zip";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(0, 3).toString() === "GIF") return "image/gif";
  return null;
}

/** Validated upload: size, extension and magic-byte checks; ZIPs are safely extracted into a project. */
export const POST = route(async (req, { user }) => {
  await rateLimit(`upload:${user.id}`, 30, 600);
  const maxBytes = Number(process.env.MAX_UPLOAD_MB ?? 4) * 1024 * 1024;
  const form = await req.formData().catch(() => { throw new HttpError(400, "Form upload tidak valid"); });
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "File tidak ditemukan");
  if (file.size === 0) throw new HttpError(400, "File kosong");
  if (file.size > maxBytes) throw new HttpError(413, `Ukuran file melebihi ${process.env.MAX_UPLOAD_MB ?? 4} MB`);
  const name = file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 150) || "upload";
  const buf = Buffer.from(await file.arrayBuffer());
  const magic = sniff(buf);

  let kind: "ZIP" | "IMAGE" | "CODE" | "LOG";
  let mime = "text/plain";
  if (/\.zip$/i.test(name)) {
    if (magic !== "zip") throw new HttpError(400, "Isi file bukan ZIP yang valid");
    kind = "ZIP"; mime = "application/zip";
  } else if (magic && IMAGE.has(magic)) {
    kind = "IMAGE"; mime = magic;
  } else if (/\.(log|txt)$/i.test(name) || CODE_EXT.test(name)) {
    if (buf.includes(0)) throw new HttpError(400, "File teks berisi data biner");
    kind = /\.log$/i.test(name) ? "LOG" : "CODE";
  } else {
    throw new HttpError(415, "Tipe file tidak didukung. Gunakan ZIP, gambar (PNG/JPG/WEBP/GIF), file kode, atau log.");
  }

  const saved = await saveUpload({ userId: user.id, filename: name, mimeType: mime, kind, data: buf });
  let project: { id: string; name: string; files: number; skipped: number } | null = null;
  if (kind === "ZIP") {
    const { files, skipped } = await extractZipSafely(buf);
    if (!files.length) throw new HttpError(400, "ZIP tidak berisi file teks/kode yang dapat dibaca");
    const p = await one<{ id: string }>(`INSERT INTO projects (user_id, name, description, source) VALUES ($1,$2,$3,'UPLOADED') RETURNING id`, [user.id, name.replace(/\.zip$/i, ""), `Diunggah dari ${name}`]);
    await upsertProjectFiles(p!.id, files, null);
    await query(`UPDATE uploaded_files SET project_id = $1 WHERE id = $2`, [p!.id, saved.id]);
    project = { id: p!.id, name: name.replace(/\.zip$/i, ""), files: files.length, skipped: skipped.length };
  }
  return json({ id: saved.id, filename: name, kind, size: buf.byteLength, mimeType: mime, project });
});
