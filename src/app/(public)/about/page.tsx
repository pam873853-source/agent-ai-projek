import { StaticPage } from "../StaticPage";
export const metadata = { title: "About" };
export default function Page() {
  return (
    <StaticPage eyebrow="ABOUT" title="Tentang AGENT AI">
      <p>AGENT AI — 6 PEKERJA adalah workspace multi-agent: enam pekerja AI (Raka, Liana, Misel, Bima, Kelly, Dimas) yang masing-masing terhubung ke provider AI sungguhan dan bekerja sama melalui orchestrator di backend.</p>
      <h2>Prinsip</h2>
      <ul><li>Tidak ada jawaban palsu: jika API key provider belum dikonfigurasi, agent berstatus NOT CONFIGURED.</li><li>Status di kantor 3D berasal dari tugas yang benar-benar berjalan.</li><li>API key hanya disimpan di server (env atau terenkripsi AES-256-GCM di database).</li></ul>
    </StaticPage>
  );
}
