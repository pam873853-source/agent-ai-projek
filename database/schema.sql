-- =====================================================================
-- AGENT AI — 6 PEKERJA
-- Complete PostgreSQL schema for Neon (single file, idempotent).
-- Run with:  npm run db:push   (or paste into the Neon SQL Editor)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- 1. users
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                 TEXT UNIQUE,
  username              TEXT NOT NULL,
  name                  TEXT NOT NULL DEFAULT '',
  password_hash         TEXT NOT NULL,
  role                  TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  status                TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'BLOCKED')),
  must_change_password  BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at         TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));

-- ---------------------------------------------------------------------
-- 2. sessions (token is stored as SHA-256 hash only)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL UNIQUE,
  ip            TEXT,
  user_agent    TEXT,
  expires_at    TIMESTAMPTZ NOT NULL,
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions (expires_at);

-- password reset tokens (hash only)
CREATE TABLE IF NOT EXISTS password_resets (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- rate limiting buckets (works across serverless instances)
CREATE TABLE IF NOT EXISTS rate_limits (
  key       TEXT PRIMARY KEY,
  count     INTEGER NOT NULL DEFAULT 0,
  reset_at  TIMESTAMPTZ NOT NULL
);

-- ---------------------------------------------------------------------
-- 5. agents
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agents (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL,
  name         TEXT NOT NULL,
  role         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  personality  TEXT NOT NULL DEFAULT '',
  skills       JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled      BOOLEAN NOT NULL DEFAULT TRUE,
  last_status  TEXT NOT NULL DEFAULT 'IDLE',
  last_status_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 6. agent_configs (no API keys here — keys come from env or the encrypted provider_credentials table)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_configs (
  agent_id           TEXT PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
  provider           TEXT NOT NULL CHECK (provider IN ('anthropic', 'openai', 'gemini', 'groq', 'openrouter')),
  model              TEXT NOT NULL,
  temperature        NUMERIC(3,2) NOT NULL DEFAULT 0.4,
  max_tokens         INTEGER NOT NULL DEFAULT 4096,
  system_prompt      TEXT,
  timeout_ms         INTEGER NOT NULL DEFAULT 120000,
  fallback_provider  TEXT CHECK (fallback_provider IN ('anthropic', 'openai', 'gemini', 'groq', 'openrouter')),
  fallback_model     TEXT,
  connection_status  TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (connection_status IN ('UNKNOWN', 'CONNECTED', 'FAILED', 'NOT_CONFIGURED')),
  last_tested_at     TIMESTAMPTZ,
  last_error         TEXT,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- provider-level API keys set from the Admin Panel (AES-256-GCM encrypted, never returned to the browser)
CREATE TABLE IF NOT EXISTS provider_credentials (
  provider       TEXT PRIMARY KEY CHECK (provider IN ('anthropic', 'openai', 'gemini', 'groq', 'openrouter')),
  encrypted_key  TEXT NOT NULL,
  key_hint       TEXT NOT NULL,
  updated_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 9. projects
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  source       TEXT NOT NULL DEFAULT 'GENERATED' CHECK (source IN ('GENERATED', 'UPLOADED', 'MANUAL')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projects_user_idx ON projects (user_id, updated_at DESC);

-- ---------------------------------------------------------------------
-- 3. conversations
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conversations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL DEFAULT 'Percakapan baru',
  mode        TEXT NOT NULL DEFAULT 'auto',
  project_id  UUID REFERENCES projects(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_user_idx ON conversations (user_id, updated_at DESC);

-- ---------------------------------------------------------------------
-- 7. agent_tasks (task queue + assignment + progress + result)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_tasks (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id  UUID REFERENCES conversations(id) ON DELETE CASCADE,
  project_id       UUID REFERENCES projects(id) ON DELETE SET NULL,
  parent_task_id   UUID REFERENCES agent_tasks(id) ON DELETE CASCADE,
  agent_id         TEXT NOT NULL REFERENCES agents(id),
  assigned_by      TEXT NOT NULL DEFAULT 'user',
  title            TEXT NOT NULL,
  instruction      TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  phase            TEXT NOT NULL DEFAULT 'QUEUED',
  progress         INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  result           TEXT,
  error            TEXT,
  attempts         INTEGER NOT NULL DEFAULT 0,
  max_attempts     INTEGER NOT NULL DEFAULT 2,
  provider_used    TEXT,
  model_used       TEXT,
  started_at       TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_tasks_user_idx ON agent_tasks (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS agent_tasks_agent_status_idx ON agent_tasks (agent_id, status);
CREATE INDEX IF NOT EXISTS agent_tasks_conversation_idx ON agent_tasks (conversation_id);

-- ---------------------------------------------------------------------
-- 4. messages
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS messages (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role             TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'event', 'system')),
  agent_id         TEXT REFERENCES agents(id),
  task_id          UUID REFERENCES agent_tasks(id) ON DELETE SET NULL,
  content          TEXT NOT NULL DEFAULT '',
  attachments      JSONB NOT NULL DEFAULT '[]'::jsonb,
  status           TEXT NOT NULL DEFAULT 'COMPLETED',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, created_at);

-- ---------------------------------------------------------------------
-- 8. task_logs (agent communication + activity feed)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS task_logs (
  id          BIGSERIAL PRIMARY KEY,
  task_id     UUID REFERENCES agent_tasks(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
  agent_id    TEXT REFERENCES agents(id),
  level       TEXT NOT NULL DEFAULT 'INFO' CHECK (level IN ('INFO', 'WARN', 'ERROR', 'HANDOFF', 'SUCCESS')),
  message     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_logs_task_idx ON task_logs (task_id);
CREATE INDEX IF NOT EXISTS task_logs_user_idx ON task_logs (user_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 10. project_files
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS project_files (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  path              TEXT NOT NULL,
  content           TEXT NOT NULL DEFAULT '',
  is_binary         BOOLEAN NOT NULL DEFAULT FALSE,
  size              INTEGER NOT NULL DEFAULT 0,
  updated_by_agent  TEXT REFERENCES agents(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, path)
);

-- ---------------------------------------------------------------------
-- 11. uploaded_files
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uploaded_files (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id  UUID REFERENCES conversations(id) ON DELETE SET NULL,
  project_id       UUID REFERENCES projects(id) ON DELETE SET NULL,
  filename         TEXT NOT NULL,
  mime_type        TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('ZIP', 'IMAGE', 'CODE', 'LOG')),
  size             INTEGER NOT NULL,
  storage          TEXT NOT NULL DEFAULT 'DB' CHECK (storage IN ('DB', 'FS')),
  data             BYTEA,
  storage_path     TEXT,
  sha256           TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uploaded_files_user_idx ON uploaded_files (user_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 12. notifications
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL DEFAULT 'INFO',
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  link        TEXT,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 13. system_settings
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 14. admin_logs
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_logs (
  id          BIGSERIAL PRIMARY KEY,
  admin_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  target      TEXT,
  details     JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip          TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_logs_created_idx ON admin_logs (created_at DESC);

-- ---------------------------------------------------------------------
-- 15. api_usage
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS api_usage (
  id             BIGSERIAL PRIMARY KEY,
  user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  agent_id       TEXT REFERENCES agents(id),
  task_id        UUID REFERENCES agent_tasks(id) ON DELETE SET NULL,
  provider       TEXT NOT NULL,
  model          TEXT NOT NULL,
  input_tokens   INTEGER NOT NULL DEFAULT 0,
  output_tokens  INTEGER NOT NULL DEFAULT 0,
  latency_ms     INTEGER NOT NULL DEFAULT 0,
  success        BOOLEAN NOT NULL,
  error          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS api_usage_created_idx ON api_usage (created_at DESC);
CREATE INDEX IF NOT EXISTS api_usage_provider_idx ON api_usage (provider, success);


-- ---------------------------------------------------------------------
-- 16. provider_rate_limits — latest REAL rate-limit numbers returned by each provider
--     (parsed from response headers such as x-ratelimit-* / anthropic-ratelimit-*).
--     One row per provider, overwritten on every API call.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS provider_rate_limits (
  provider        TEXT PRIMARY KEY CHECK (provider IN ('anthropic', 'openai', 'gemini', 'groq', 'openrouter')),
  model           TEXT,
  status_code     INTEGER,
  buckets         JSONB NOT NULL DEFAULT '[]',
  retry_after_s   INTEGER,
  quota           JSONB,
  last_error      TEXT,
  last_429_at     TIMESTAMPTZ,
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 17. github_accounts — GitHub OAuth (login & koneksi repo). Token disimpan terenkripsi AES-256-GCM.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS github_accounts (
  user_id       UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  github_id     BIGINT NOT NULL UNIQUE,
  login         TEXT NOT NULL,
  name          TEXT,
  avatar_url    TEXT,
  email         TEXT,
  access_token  TEXT NOT NULL,
  scope         TEXT NOT NULL DEFAULT '',
  connected_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS github_repo TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS github_branch TEXT;

-- =====================================================================
-- SEED DATA (safe to re-run)
-- =====================================================================
INSERT INTO agents (id, code, name, role, description, personality, skills, sort_order) VALUES
('raka',  '01', 'RAKA',  'Frontend Coder',
 'Menulis HTML, CSS, JavaScript, React dan Next.js. Membuat komponen, halaman, struktur folder dan desain responsif.',
 'Fokus, rapi, suka kode yang bersih.',
 '["HTML","CSS","JavaScript","React","Next.js","Responsive design","Struktur proyek"]', 1),
('liana', '02', 'LIANA', 'Bug Fixer & Debugging Engineer',
 'Mendeteksi dan memperbaiki bug JavaScript, Python, PHP, HTML/CSS, Next.js dan backend. Membaca ZIP proyek dan menghasilkan file perbaikan.',
 'Teliti, sabar, analitis.',
 '["Debugging","Syntax error","JavaScript","Python","PHP","Next.js","Analisis log"]', 2),
('misel', '03', 'MISEL', '3D Designer & UI/UX Specialist',
 'Mendesain UI, dashboard, layout, palet warna, konsep animasi, karakter 3D dan menganalisis screenshot.',
 'Kreatif, detail, peka estetika.',
 '["UI design","UX review","Design system","Animasi","3D character","Analisis screenshot"]', 3),
('bima',  '04', 'BIMA',  'Backend Engineer',
 'Membuat REST API, database, autentikasi, session, CRUD, middleware, upload file dan integrasi PostgreSQL.',
 'Sistematis, tenang, peduli keamanan.',
 '["REST API","PostgreSQL","Auth","Session","CRUD","Middleware","Upload file"]', 4),
('kelly', '05', 'KELLY', 'Conversation AI & AI Coordinator',
 'Asisten utama. Memahami perintah, membagi pekerjaan ke tim, mengawasi progres dan merangkum hasil.',
 'Ramah, komunikatif, terorganisir.',
 '["Percakapan","Analisis kebutuhan","Perencanaan","Delegasi","Laporan progres"]', 5),
('dimas', '06', 'DIMAS', 'QA Tester & Quality Assurance',
 'Menguji website, navigasi, form, responsivitas, API dan performa. Membuat laporan pengujian dan mengirim bug ke Liana.',
 'Skeptis, tertib, berorientasi kualitas.',
 '["Static analysis","HTTP testing","Accessibility","Performance","Laporan QA","Regression test"]', 6)
ON CONFLICT (id) DO NOTHING;

INSERT INTO agent_configs (agent_id, provider, model, temperature, max_tokens, fallback_provider, fallback_model) VALUES
('raka',  'anthropic',  'claude-sonnet-4-5',               0.30, 8192, 'openrouter', 'anthropic/claude-sonnet-4.5'),
('liana', 'openai',     'gpt-4.1',                         0.20, 16384, 'openrouter', 'openai/gpt-4.1'),
('misel', 'gemini',     'gemini-2.5-flash',                0.70, 6144, 'openrouter', 'google/gemini-2.5-flash'),
('bima',  'anthropic',  'claude-sonnet-4-5',               0.30, 8192, 'openrouter', 'anthropic/claude-sonnet-4.5'),
('kelly', 'openrouter', 'openai/gpt-4.1-mini',             0.60, 2048, 'gemini',     'gemini-2.5-flash'),
('dimas', 'groq',       'llama-3.3-70b-versatile',         0.20, 4096, 'gemini',     'gemini-2.5-flash')
ON CONFLICT (agent_id) DO NOTHING;

INSERT INTO system_settings (key, value) VALUES
('system_status', '"ONLINE"'),
('maintenance_message', '"Kami sedang melakukan pemeliharaan sistem. Silakan kembali beberapa saat lagi."'),
('landing', '{"heroTitle":"Meet Your 6 AI Workers.","heroDescription":"Enam pekerja AI dengan kemampuan berbeda yang bekerja bersama untuk membangun, memperbaiki, mendesain, dan menguji proyek digital Anda.","showOffice":true}'),
('agent_settings', '{"autoMode":true,"maxFixCycles":1,"allowRegistration":true}')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------
-- 18. Foto profil pengguna (disimpan di DB agar permanen di Vercel)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_avatars (
  user_id     UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mime_type   TEXT NOT NULL,
  size        INTEGER NOT NULL,
  data        BYTEA NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
