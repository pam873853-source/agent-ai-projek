import { route } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { loadAvatar } from "@/lib/avatar";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Menyajikan foto profil. URL memuat ?v=<versi>, jadi aman di-cache lama di browser. */
export const GET = route<{ userId: string }>(async (req, { params }) => {
  if (!UUID.test(params.userId)) throw new HttpError(404, "Foto tidak ditemukan");
  const row = await loadAvatar(params.userId);
  if (!row) throw new HttpError(404, "Foto tidak ditemukan");
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.mime_type,
      "Content-Length": String(row.data.byteLength),
      "Cache-Control": versioned ? "private, max-age=31536000, immutable" : "private, no-cache",
      "Last-Modified": new Date(row.updated_at).toUTCString(),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": "inline",
    },
  });
}, { skipMaintenance: true, allowPasswordChange: true });
