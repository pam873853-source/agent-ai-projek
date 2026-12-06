# AGENT AI — 6 PEKERJA

- Live: [agent-ai-projek.vercel.app](https://agent-ai-projek.vercel.app)
- GitHub: [github.com/pam873853-source](https://github.com/pam873853-source)
- Saluran WhatsApp: [whatsapp.com/channel/0029VbEbK4dHgZWWJmXFP52o](https://whatsapp.com/channel/0029VbEbK4dHgZWWJmXFP52o)

Multi-Agent AI Workspace dengan kantor 3D bergaya pixel. Enam pekerja AI (RAKA, LIANA, MISEL, BIMA, KELLY, DIMAS) bekerja lewat API AI sungguhan, dengan backend lengkap: autentikasi berbasis sesi database, RBAC, maintenance mode, file manager, proyek ZIP, riwayat tugas, dan panel admin.

## Teknologi

- Next.js (App Router) + React + TypeScript, Tailwind CSS
- Three.js, React Three Fiber, Drei, Framer Motion, Lucide
- Route Handlers + Server-Sent Events (streaming)
- Zod (validasi), PostgreSQL (Neon) via `pg`
- Argon2id (`@node-rs/argon2`), AES-256-GCM untuk enkripsi API key
- Provider AI: Anthropic, OpenAI, Google Gemini, Groq, OpenRouter
- Vitest (unit test), Playwright (e2e)

## Para pekerja

| Agent | Peran | Provider default |
|---|---|---|
| RAKA (cowok) | Frontend Coder | Anthropic (Claude) |
| LIANA (cewek) | Bug Fixer & Debugging Engineer | Anthropic / OpenAI |
| MISEL (cewek) | 3D Designer & UI/UX Specialist | Gemini |
| BIMA (cowok) | Backend Engineer | OpenAI / Anthropic |
| KELLY (cewek) | Conversation AI & Koordinator | OpenAI / Gemini |
| DIMAS (cowok) | QA Tester & Quality Assurance | Groq / Gemini |

Provider dan model setiap agent bisa diubah di Admin Panel → Manage Agents. Jika API key provider belum diatur, agent berstatus **NOT CONFIGURED** dan chat mengembalikan error yang jelas, tanpa jawaban palsu.

## API key: satu per PROVIDER, bukan per agent

Tidak ada "API key Dimas" atau "API key Raka". Key disimpan per provider (Anthropic, OpenAI, Gemini, Groq, OpenRouter), lalu setiap agent memakai key dari provider yang dipilih. Ada dua cara mengisinya:

1. Environment variable: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`.
2. Admin Panel → API Configuration. Key dienkripsi AES-256-GCM memakai `ENCRYPTION_KEY` sebelum disimpan ke database, lalu hanya ditampilkan dalam bentuk tersamar.

API key tidak pernah dikirim ke browser.

## Instalasi lokal

Prasyarat: Node.js 20+ dan database PostgreSQL (Neon atau lokal).

```bash
git clone https://github.com/pam873853-source/agent-ai-projek.git
cd agent-ai-projek
npm install
cp .env.example .env
```

Isi `.env`:

```env
DATABASE_URL=postgres://...            # connection string Neon
AUTH_SECRET=...                         # openssl rand -base64 48
ENCRYPTION_KEY=...                      # openssl rand -hex 32 (enkripsi API key di database)
ADMIN_USERNAME=OLPI STORE
ADMIN_INITIAL_PASSWORD=...              # password awal admin, hanya untuk login pertama
APP_URL=http://localhost:3000          # produksi: https://agent-ai-projek.vercel.app
ANTHROPIC_API_KEY=...                   # opsional, bisa juga lewat Admin Panel
```

Buat tabel dan jalankan aplikasi:

```bash
npm run db:push              # menjalankan database/schema.sql (satu file, semua tabel)
npm run db:bootstrap-admin   # opsional: admin juga dibuat otomatis saat login pertama
npm run dev                  # http://localhost:3000
```

Build untuk produksi: `npm run build && npm start`.

## Menghubungkan Neon PostgreSQL

1. Buat proyek di [neon.tech](https://neon.tech).
2. Buka Dashboard → Connection Details, lalu salin **pooled connection string** (berakhiran `?sslmode=require`).
3. Isi `DATABASE_URL` dengan string tersebut.
4. Jalankan `npm run db:push`. Skema ada di **satu file**, `database/schema.sql`, dan aman dijalankan ulang (`IF NOT EXISTS`). Kamu juga bisa menempelkan isinya ke SQL Editor di Neon.

## Akun admin

- Admin pertama dibuat dari `ADMIN_USERNAME` dan `ADMIN_INITIAL_PASSWORD`. Kredensial tidak ditulis di kode.
- Pada login pertama (`/admin/login`), admin **wajib mengganti password**. Sebelum diganti, semua API mengembalikan `PASSWORD_CHANGE_REQUIRED`.
- Setelah password diganti, `ADMIN_INITIAL_PASSWORD` tidak dipakai lagi dan sebaiknya dihapus dari environment.

## Statistik Token & Limit API Key

Menu **Statistik Token** (`/usage`) menampilkan data asli secara real-time (Server-Sent Events, diperbarui tiap 2 detik):

- **Limit per API key**: dibaca dari header respons asli setiap kali agent memanggil provider, yaitu `x-ratelimit-*` untuk OpenAI, Groq, dan OpenRouter serta `anthropic-ratelimit-*` untuk Anthropic. Isinya sisa/limit request dan token beserta hitung mundur reset. Disimpan di tabel `provider_rate_limits`.
- **OpenRouter**: limit key, sisa limit, pemakaian harian/bulanan, dan saldo kredit diambil langsung dari `GET /api/v1/key` dan `/api/v1/credits` (khusus admin).
- **Google Gemini**: Google tidak mengirim sisa limit di header, jadi sisa kuota tidak bisa dibaca langsung. Kuota hanya tampil jika Google mengembalikan error 429.
- **Pemakaian token**: input/output token hari ini, 60 detik terakhir, per jam (24 jam), per agent, dan riwayat pemanggilan dari tabel `api_usage`. Admin melihat semua pengguna; pengguna biasa hanya melihat miliknya.
- Admin bisa menekan **Cek limit sekarang** untuk mengirim satu request kecil sungguhan agar limit terbaru terbaca. Request ini memakai beberapa token dan tercatat di statistik.
- Saldo/tagihan OpenAI, Anthropic, dan Groq tidak tersedia lewat API key biasa; cek di dashboard masing-masing provider.

Setelah update, jalankan ulang `npm run db:push` agar tabel baru `provider_rate_limits` dibuat di Neon (aman dijalankan berulang).

## Anti-bot Cloudflare Turnstile

Setiap pengunjung harus lolos verifikasi Cloudflare Turnstile di halaman `/verify` **sebelum** bisa membuka landing page atau halaman lain. Setelah lolos, browser menerima cookie `agentai_human` (HttpOnly, ditandatangani HMAC dengan `AUTH_SECRET`, terikat ke User-Agent) yang berlaku 24 jam. Set `CLOUDFLARE_TURNSTILE_GATE=false` bila hanya ingin melindungi form.

Selain itu, form **Login**, **Daftar**, **Login Admin**, dan **Lupa password** tetap memverifikasi Turnstile di server agar tidak bisa disalahgunakan bot yang langsung memanggil API (brute-force password, pendaftaran massal, spam e-mail reset).

Catatan: gerbang juga menahan crawler mesin pencari (Google dsb.) — `robots.txt` dan `sitemap.xml` tetap terbuka.

1. Buka Cloudflare dashboard → **Turnstile** → **Add widget**.
2. Tambahkan domain `agent-ai-projek.vercel.app` (dan `localhost` untuk development), mode **Managed**.
3. Salin **Site Key** → `CLOUDFLARE_TURNSTILE_SITE_KEY`, **Secret Key** → `CLOUDFLARE_TURNSTILE_SECRET_KEY` di Vercel → Environment Variables, lalu redeploy.

Token diverifikasi di server (`/siteverify`) untuk setiap permintaan. Bila salah satu kunci kosong, verifikasi otomatis nonaktif.

## Login & integrasi GitHub

- **Masuk / Daftar dengan GitHub** di halaman `/login` dan `/register`. Akun dibuat otomatis (atau ditautkan ke akun dengan e-mail terverifikasi yang sama).
- **Menu GitHub** di sidebar (`/github`): hubungkan/putuskan akun, lihat repositori, **Impor ke Projects** (repo diunduh sebagai ZIP dan diekstrak aman), dan **Push ke GitHub** (semua file proyek dikirim sebagai satu commit ke repo yang ada atau repo baru).
- Token akses GitHub disimpan terenkripsi (AES-256-GCM, `ENCRYPTION_KEY`) di tabel `github_accounts`; tabel dibuat otomatis bila belum ada.

Setup sekali: buat OAuth App di <https://github.com/settings/developers> dengan callback `APP_URL/api/auth/github/callback`, lalu isi `GITHUB_CLIENT_ID` dan `GITHUB_CLIENT_SECRET` di Vercel → Environment Variables dan redeploy.

## Mode Tampilan

Tersedia tiga mode: **Sistem** (mengikuti pengaturan perangkat), **Gelap**, dan **Terang**. Pilih lewat tombol di navbar, topbar dashboard, halaman login, atau menu Settings → Tampilan. Pilihan disimpan di browser (localStorage, hanya preferensi tampilan) dan diterapkan sebelum halaman dirender sehingga tidak berkedip.

## Keamanan

- Password di-hash dengan Argon2id. Sesi disimpan di database (token di-hash SHA-256) dan dikirim lewat cookie HTTP-only, `SameSite=Lax`, dan `Secure` di produksi.
- CSRF: setiap request API yang mengubah data wajib membawa header `Origin` yang sama dengan `APP_URL` (dicek di `src/proxy.ts`), ditambah cookie `SameSite=Lax`.
- Rate limiting berbasis database untuk login, register, reset password, chat, dan upload.
- RBAC (`user`, `admin`) dicek di server untuk halaman maupun API.
- Maintenance mode ditegakkan di backend: API user mengembalikan `503 MAINTENANCE`, dashboard dialihkan ke `/maintenance`, landing page tetap bisa dibuka, dan admin tetap bisa masuk.
- Upload ZIP: perlindungan ZIP-Slip (`../`, path absolut), batas jumlah file dan ukuran ekstraksi (anti zip-bomb), daftar ekstensi berbahaya, serta tidak ada kode dari upload yang dieksekusi.
- Pengecekan URL oleh Dimas memiliki proteksi SSRF (IP privat/lokal diblokir).
- `ENCRYPTION_KEY` (minimal 32 karakter; format hex 64 karakter, base64 32 byte, atau passphrase panjang) dipakai khusus untuk enkripsi API key, terpisah dari `AUTH_SECRET` (sesi). Jangan mengganti `ENCRYPTION_KEY` setelah ada API key tersimpan, karena key lama tidak bisa didekripsi lagi dan harus disimpan ulang di Admin Panel. Jika `ENCRYPTION_KEY` kosong, aplikasi memakai `AUTH_SECRET` sebagai cadangan; key yang disimpan sebelum `ENCRYPTION_KEY` diisi tetap bisa dibaca.
- `.env` ada di `.gitignore`. Jangan pernah commit secret asli.

## Deploy ke Vercel

1. Import repo ini di [vercel.com/new](https://vercel.com/new).
2. Isi Environment Variables: `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `ADMIN_USERNAME`, `ADMIN_INITIAL_PASSWORD`, `APP_URL=https://agent-ai-projek.vercel.app`, dan API key provider (opsional).
3. Deploy. Jalankan `npm run db:push` sekali dari komputer lokal dengan `DATABASE_URL` Neon yang sama.
4. `vercel.json` sudah disertakan (region `sin1` Singapura, dekat Neon `ap-southeast-1`, header keamanan, dan batas durasi fungsi). Route chat memakai `maxDuration = 300`. Paket Hobby Vercel dibatasi lebih pendek, jadi jawaban panjang bisa terpotong. Gunakan paket Pro jika perlu.
5. Jangan isi `STORAGE_PATH` di Vercel, karena file disimpan di PostgreSQL.

## Struktur folder

```
database/schema.sql      satu file skema lengkap (semua tabel + seed)
scripts/                 db-push, bootstrap-admin
src/app/(public)         landing, about, docs, privacy, terms, maintenance
src/app/(auth)           login, register, forgot/reset/change password
src/app/(dashboard)      dashboard, workers, workspace, projects, files, history, settings
src/app/admin            panel admin (agents, api-config, users, system, logs)
src/app/api              semua Route Handler (auth, chat SSE, tasks, files, projects, admin, ...)
src/agents               orchestrator, router, runner, definisi tiap worker
src/lib                  db, auth, security (crypto, rate-limit, ssrf, zip), ai-providers, qa, storage
src/components           UI: landing, office3d, chat, files, admin, layout
tests/unit, tests/e2e    Vitest & Playwright
```

## Testing

```bash
npm test            # unit test (router, file, zip-slip, static check, crypto)
npm run lint        # type-check TypeScript
npm run test:e2e    # Playwright smoke test (butuh server berjalan dan: npx playwright install chromium)
```

## Keterbatasan (jujur)

- **Tidak ada sandbox eksekusi kode.** Kode dari AI atau upload tidak pernah dijalankan. DIMAS melakukan analisis statis sungguhan (parser TypeScript: error sintaks, `any`, `console.log`, `eval`, secret yang ter-hardcode, dll.) dan pengecekan HTTP pada URL publik. Tidak ada Lighthouse. Tes browser Playwright hanya aktif jika `PLAYWRIGHT_ENABLED=true` di server yang memiliki Chromium (bukan Vercel).
- **Email reset password** membutuhkan `RESEND_API_KEY` dan `EMAIL_FROM`. Tanpa keduanya, link reset dicatat di log server, atau admin bisa membuat link reset dari panel Users.
- **Batas upload** sekitar 4 MB per file (`MAX_UPLOAD_MB`), mengikuti batas body request Vercel (4,5 MB).
- **SSE status** tersambung ulang otomatis sekitar setiap 50 detik karena batas durasi fungsi serverless.
- **Nama model** default bisa sudah usang seiring waktu. Ubah lewat Admin Panel → Manage Agents.
- **Karakter 3D** dibangun dari geometri Three.js (voxel), bukan file `.glb`. Folder `public/models` disediakan bila ingin menambah model sendiri.
- Jika pengguna menutup stream di tengah jalan, tampilan berhenti, tetapi tugas di server bisa tetap selesai dan tersimpan di riwayat.
- Status "bekerja" pada agent hanya muncul ketika tugas benar-benar sedang diproses di backend. Tanpa API key, statusnya NOT CONFIGURED.
