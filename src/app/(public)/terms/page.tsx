import { StaticPage } from "../StaticPage";
export const metadata = { title: "Terms" };
export default function Page() {
  return (
    <StaticPage eyebrow="LEGAL" title="Terms of Service">
      <p>Dengan menggunakan AGENT AI Anda setuju untuk tidak mengunggah konten ilegal, malware, atau data yang bukan milik Anda.</p>
      <p>Hasil yang dibuat AI dapat mengandung kesalahan. Tinjau dan uji kode sebelum digunakan di produksi.</p>
      <p>Admin berhak memblokir akun yang menyalahgunakan layanan dan mengaktifkan mode maintenance kapan saja.</p>
    </StaticPage>
  );
}
