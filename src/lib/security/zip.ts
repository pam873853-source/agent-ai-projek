import JSZip from "jszip";
import { safeRelativePath } from "@/lib/files";
import { HttpError } from "@/lib/errors";

export const ZIP_LIMITS = {
  maxEntries: 3000,
  maxTotalBytes: 60 * 1024 * 1024,
  maxFileBytes: 2 * 1024 * 1024,
  maxRatio: 200,
};

const SKIP_DIRS = /(^|\/)(node_modules|\.git|\.next|dist|build|\.vercel|__pycache__|vendor|\.venv|venv)(\/|$)/;
const TEXT_EXT = /\.(m?[jt]sx?|cjs|json|html?|css|scss|sass|less|md|mdx|txt|py|php|rb|go|rs|java|kt|c|cc|cpp|h|hpp|cs|sql|prisma|ya?ml|toml|ini|env\.example|xml|svg|sh|bat|vue|svelte|astro|graphql|gql|lock|log|conf|dockerfile|gitignore|editorconfig)$/i;

export interface ExtractedFile { path: string; content: string; size: number }
export interface ExtractResult { files: ExtractedFile[]; skipped: { path: string; reason: string }[] }

/**
 * Safe ZIP extraction into memory (never written to disk, never executed):
 * ZIP-slip / path traversal rejection, symlink rejection, entry count, per-file & total size limits, compression-ratio bomb check.
 */
export async function extractZipSafely(data: Uint8Array | Buffer): Promise<ExtractResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data, { checkCRC32: true });
  } catch {
    throw new HttpError(400, "File ZIP rusak atau tidak valid");
  }
  const entries = Object.values(zip.files);
  if (entries.length > ZIP_LIMITS.maxEntries) throw new HttpError(400, `ZIP berisi terlalu banyak file (maks ${ZIP_LIMITS.maxEntries})`);
  const files: ExtractedFile[] = [];
  const skipped: ExtractResult["skipped"] = [];
  let total = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    // JSZip silently normalises "../" — validate the ORIGINAL name so traversal entries are rejected, not rewritten.
    const original = (entry as unknown as { unsafeOriginalName?: string }).unsafeOriginalName ?? entry.name;
    const path = safeRelativePath(original) && safeRelativePath(entry.name);
    if (!path) { skipped.push({ path: original, reason: "path tidak aman (traversal/absolut)" }); continue; }
    // unix symlink flag in external attributes
    const unixMode = (entry.unixPermissions as number | null) ?? 0;
    if ((unixMode & 0o170000) === 0o120000) { skipped.push({ path, reason: "symlink ditolak" }); continue; }
    if (SKIP_DIRS.test(path)) { skipped.push({ path, reason: "folder build/dependency dilewati" }); continue; }
    const meta = (entry as unknown as { _data?: { uncompressedSize?: number; compressedSize?: number } })._data;
    const declared = meta?.uncompressedSize ?? 0;
    if (declared > ZIP_LIMITS.maxFileBytes) { skipped.push({ path, reason: "file terlalu besar" }); continue; }
    if (meta?.compressedSize && declared / Math.max(1, meta.compressedSize) > ZIP_LIMITS.maxRatio) {
      throw new HttpError(400, "ZIP terindikasi zip bomb (rasio kompresi tidak wajar)");
    }
    const base = path.split("/").pop()!.toLowerCase();
    if (!TEXT_EXT.test(path) && !["dockerfile", "makefile", "procfile", ".env.example", ".gitignore"].includes(base)) {
      skipped.push({ path, reason: "file biner/tidak didukung" });
      continue;
    }
    const buf = await entry.async("uint8array");
    if (buf.byteLength > ZIP_LIMITS.maxFileBytes) { skipped.push({ path, reason: "file terlalu besar" }); continue; }
    total += buf.byteLength;
    if (total > ZIP_LIMITS.maxTotalBytes) throw new HttpError(400, "Total ukuran ekstraksi melebihi batas");
    const content = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (content.includes("\u0000")) { skipped.push({ path, reason: "konten biner" }); continue; }
    files.push({ path, content, size: buf.byteLength });
  }
  // strip a single common root folder (e.g. my-app/...)
  const roots = new Set(files.map((f) => f.path.split("/")[0]));
  if (roots.size === 1 && files.every((f) => f.path.includes("/"))) {
    const root = [...roots][0] + "/";
    for (const f of files) f.path = f.path.slice(root.length);
  }
  return { files, skipped };
}
