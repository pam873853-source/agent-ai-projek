"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { UserAvatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import { api } from "@/lib/client";

const SIZE = 512;
const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

/** Potong tengah jadi persegi + kecilkan ke 512px di browser, supaya upload ringan & foto tajam. */
async function toSquare(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Gambar tidak bisa dibaca")); i.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    if (!s) throw new Error("Gambar tidak valid");
    const out = Math.min(SIZE, s);
    const c = document.createElement("canvas"); c.width = out; c.height = out;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, out, out);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/webp", 0.9));
    if (blob && blob.type === "image/webp") return blob;
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Gagal memproses gambar"))), "image/jpeg", 0.9));
  } finally { URL.revokeObjectURL(url); }
}

export function AvatarEditor({ name, username, initialUrl }: { name: string; username: string; initialUrl: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [preview, setPreview] = useState<{ blob: Blob; src: string } | null>(null);
  const [busy, setBusy] = useState<"save" | "delete" | "prep" | null>(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => setUrl(initialUrl), [initialUrl]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.src); }, [preview]);

  const pick = async (file?: File | null) => {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) { toast("error", "Format tidak didukung", "Gunakan foto PNG, JPG, WEBP, atau GIF."); return; }
    if (file.size > 15 * 1024 * 1024) { toast("error", "Foto terlalu besar", "Maksimal 15 MB sebelum dikompres."); return; }
    setBusy("prep");
    try { const blob = await toSquare(file); setPreview({ blob, src: URL.createObjectURL(blob) }); }
    catch (e: any) { toast("error", "Gagal membaca foto", e.message); }
    finally { setBusy(null); if (input.current) input.current.value = ""; }
  };

  const save = async () => {
    if (!preview) return;
    setBusy("save");
    try {
      const fd = new FormData();
      fd.append("file", preview.blob, preview.blob.type === "image/webp" ? "avatar.webp" : "avatar.jpg");
      const r = await api<{ avatarUrl: string }>("/api/auth/avatar", { method: "POST", body: fd });
      setUrl(r.avatarUrl); setPreview(null);
      toast("success", "Foto profil diperbarui", "Foto tersimpan permanen di akun Anda.");
      router.refresh();
    } catch (e: any) { toast("error", "Gagal menyimpan foto", e.message); }
    finally { setBusy(null); }
  };

  const remove = async () => {
    if (!(await confirm({ title: "Hapus foto profil?", description: "Foto akan diganti dengan inisial nama Anda.", confirmLabel: "Hapus foto", tone: "danger", icon: "trash" }))) return;
    setBusy("delete");
    try { await api("/api/auth/avatar", { method: "DELETE" }); setUrl(null); toast("success", "Foto profil dihapus"); router.refresh(); }
    catch (e: any) { toast("error", "Gagal menghapus foto", e.message); }
    finally { setBusy(null); }
  };

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-input/40 p-4 sm:flex-row sm:items-center">
      <button type="button" onClick={() => input.current?.click()} disabled={!!busy}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
        className={`focus-ring group relative shrink-0 rounded-full ${drag ? "ring-2 ring-fg ring-offset-2 ring-offset-bg" : ""}`} aria-label="Ganti foto profil">
        <UserAvatar src={preview?.src ?? url} name={name} username={username} className="size-24 rounded-full !text-2xl" />
        <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          {busy === "prep" ? <Loader2 className="size-6 animate-spin" /> : <Camera className="size-6" />}
        </span>
        <span className="absolute bottom-0 right-0 grid size-8 place-items-center rounded-full border-2 border-card bg-fg text-bg sm:hidden"><Camera className="size-4" /></span>
      </button>
      <div className="min-w-0 flex-1 text-center sm:text-left">
        <p className="text-sm font-medium">{preview ? "Pratinjau foto baru" : "Foto profil"}</p>
        <p className="mt-0.5 text-xs text-muted">{preview ? "Foto dipotong persegi otomatis. Simpan untuk menerapkan." : "PNG, JPG, WEBP, atau GIF. Klik foto atau seret file ke sini."}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
          {preview ? (
            <>
              <Button type="button" size="sm" onClick={save} loading={busy === "save"}>Simpan foto</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => setPreview(null)} disabled={busy === "save"}>Batal</Button>
            </>
          ) : (
            <>
              <Button type="button" size="sm" variant="secondary" onClick={() => input.current?.click()} disabled={!!busy}><Upload className="size-3.5" />{url ? "Ganti foto" : "Unggah foto"}</Button>
              {url && <Button type="button" size="sm" variant="ghost" onClick={remove} loading={busy === "delete"} className="!text-danger"><Trash2 className="size-3.5" />Hapus</Button>}
            </>
          )}
        </div>
      </div>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
