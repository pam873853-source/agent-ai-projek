import { StaticPage } from "../StaticPage";
export const metadata = { title: "Documentation" };
export default function Page() {
  return (
    <StaticPage eyebrow="DOCUMENTATION" title="Dokumentasi">
      <h2>Memulai</h2>
      <ol><li>Daftar akun lalu masuk.</li><li>Buka Chat Workspace. Pilih mode Auto (Kelly yang menentukan) atau pilih agent tertentu.</li><li>Kirim perintah, lampirkan ZIP/gambar/kode bila perlu.</li><li>File yang dihasilkan agent tersimpan di Projects → File Manager dan dapat diunduh sebagai ZIP.</li></ol>
      <h2>Para agent</h2>
      <ul><li><b>Raka</b> — Frontend Coder (Claude)</li><li><b>Liana</b> — Bug Fixer (OpenAI/Claude)</li><li><b>Misel</b> — UI/UX & 3D Designer (Gemini, bisa membaca screenshot)</li><li><b>Bima</b> — Backend Developer (Claude/OpenAI)</li><li><b>Kelly</b> — Coordinator (OpenRouter/OpenAI/Claude)</li><li><b>Dimas</b> — QA Tester (Groq/Gemini + analisis statis & uji HTTP nyata)</li></ul>
      <h2>Kata kunci routing</h2>
      <p>Mode Auto memilih agent berdasarkan isi perintah: &quot;bug/error/fix&quot; → Liana, &quot;desain/UI/3D&quot; → Misel, &quot;API/database/backend&quot; → Bima, &quot;test/QA&quot; → Dimas, &quot;frontend/halaman/komponen&quot; → Raka, &quot;buat aplikasi lengkap&quot; → seluruh tim dipimpin Kelly.</p>
      <h2>Batasan</h2>
      <p>Kode pengguna tidak pernah dieksekusi di server. Pengujian Dimas berupa analisis statis (parser TypeScript) dan request HTTP ke URL publik.</p>
    </StaticPage>
  );
}
