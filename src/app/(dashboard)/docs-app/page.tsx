import { PageHeader } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/primitives";
import { AGENTS } from "@/config/agents";

export const metadata = { title: "Documentation" };

export default function DocsApp() {
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader title="Documentation" desc="Cara kerja tim AI dan cara memakai workspace." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="prose-chat">
          <h2>Mode Auto</h2>
          <p>Di mode Auto, router backend membaca perintah Anda. Perintah sederhana langsung dikirim ke satu agent; perintah &quot;buat aplikasi/website lengkap&quot; menjalankan pipeline tim:</p>
          <ol><li>Kelly membuat rencana & membagi tugas</li><li>Misel membuat spesifikasi desain</li><li>Raka membangun frontend</li><li>Bima membangun backend (jika dibutuhkan)</li><li>Dimas menguji (analisis statis nyata)</li><li>Liana memperbaiki bug yang ditemukan, lalu Dimas menguji ulang</li><li>Kelly merangkum hasil</li></ol>
          <p>Setiap langkah adalah panggilan API AI sungguhan. Jika provider belum dikonfigurasi, tugas gagal dengan status <code>NOT CONFIGURED</code> — tidak ada jawaban palsu.</p>
        </Card>
        <Card className="prose-chat">
          <h2>File & proyek</h2>
          <ul><li>Agent menulis file dengan blok kode <code>```tsx file=src/app/page.tsx</code>. Blok seperti ini otomatis disimpan ke proyek.</li><li>Upload ZIP → diekstrak aman menjadi proyek (validasi ukuran, tipe, anti ZIP-Slip, batas jumlah file).</li><li>Screenshot (PNG/JPG/WEBP) dikirim ke model vision (Misel/Liana).</li><li>Unduh hasil kapan saja sebagai ZIP dari File Manager.</li></ul>
          <h2>Pengujian Dimas</h2>
          <p>Dimas menjalankan pemeriksaan sintaks TypeScript/JavaScript, validasi JSON, pengecekan referensi import, dan pemeriksaan HTML dasar. Jika Anda menyertakan URL publik, Dimas melakukan request HTTP sungguhan (status, header keamanan, waktu respons, meta tag). Kode Anda tidak pernah dieksekusi di server.</p>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">Para agent</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {AGENTS.map((a) => <div key={a.id} className="rounded-xl border border-line p-3"><p className="font-medium">{a.name} <span className="text-muted">· {a.role}</span></p><p className="mt-1 text-xs text-muted">{a.short}</p><p className="mt-2 font-mono text-[10px] text-dim">{a.workingLabel}</p></div>)}
          </div>
        </Card>
      </div>
    </div>
  );
}
