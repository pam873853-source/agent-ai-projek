import { StaticPage } from "../StaticPage";
export const metadata = { title: "Privacy Policy" };
export default function Page() {
  return (
    <StaticPage eyebrow="LEGAL" title="Privacy Policy">
      <p>Kami menyimpan data akun (email, nama, hash password Argon2id), percakapan, file yang Anda unggah, dan log penggunaan di database PostgreSQL milik operator layanan.</p>
      <p>Isi percakapan dan file yang relevan dikirim ke provider AI (Anthropic, OpenAI, Google Gemini, Groq, OpenRouter) sesuai agent yang menangani tugas. Kebijakan privasi masing-masing provider berlaku.</p>
      <p>Session disimpan dalam cookie HTTP-only. Anda dapat mencabut session aktif dari halaman Settings dan meminta penghapusan akun kepada admin.</p>
    </StaticPage>
  );
}
