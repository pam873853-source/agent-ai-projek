"use client";
import { useConfirm } from "@/components/ui/confirm";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, Lock, RefreshCw, Search, Unplug, Upload } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton, Switch } from "@/components/ui/primitives";
import { GithubIcon } from "@/components/ui/SocialIcons";
import { useToast } from "@/components/ui/toast";
import { api, timeAgo } from "@/lib/client";

interface Account { login: string; name: string | null; avatarUrl: string | null; email: string | null; scope: string; connectedAt: string; canPush: boolean }
interface Project { id: string; name: string; file_count: number; github_repo: string | null; github_branch: string | null; updated_at: string }
interface Status { configured: boolean; callbackUrl: string; account: Account | null; projects: Project[] }
interface Repo { id: number; fullName: string; name: string; private: boolean; url: string; description: string | null; defaultBranch: string; updatedAt: string; language: string | null; stars: number; canPush: boolean; fork: boolean }

export default function GithubPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [st, setSt] = useState<Status | null>(null);
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [q, setQ] = useState("");
  const [importing, setImporting] = useState<string | null>(null);

  const loadStatus = () => api<Status>("/api/github").then(setSt).catch((e) => { toast("error", "Gagal memuat status GitHub", e.message); setSt({ configured: false, callbackUrl: "", account: null, projects: [] }); });
  const loadRepos = async (p = 1) => {
    try {
      const d = await api<{ repos: Repo[]; hasMore: boolean }>(`/api/github/repos?page=${p}`);
      setRepos((cur) => (p === 1 ? d.repos : [...(cur ?? []), ...d.repos])); setHasMore(d.hasMore); setPage(p);
    } catch (e: any) { toast("error", "Gagal memuat repositori", e.message); setRepos([]); }
  };

  useEffect(() => {
    loadStatus();
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("connected")) toast("success", "GitHub terhubung");
    if (sp.get("error")) toast("error", "GitHub", sp.get("error")!);
    if (sp.get("connected") || sp.get("error")) window.history.replaceState(null, "", "/github");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (st?.account) loadRepos(1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [st?.account?.login]);

  const disconnect = async () => {
    if (!(await confirm({ title: "Putuskan akun GitHub?", description: "Token akses akan dihapus dari server. Repo dan proyek Anda tidak terhapus.", confirmLabel: "Putuskan", tone: "danger", icon: "warning" }))) return;
    try { await api("/api/github", { method: "DELETE" }); toast("success", "GitHub diputuskan"); setRepos(null); loadStatus(); } catch (e: any) { toast("error", "Gagal", e.message); }
  };
  const importRepo = async (r: Repo) => {
    setImporting(r.fullName);
    try {
      const d = await api<{ project: { id: string; name: string; files: number; skipped: number } }>("/api/github/import", { method: "POST", json: { repo: r.fullName } });
      toast("success", `Repo diimpor sebagai proyek "${d.project.name}"`, `${d.project.files} file${d.project.skipped ? `, ${d.project.skipped} dilewati` : ""}`);
      loadStatus();
    } catch (e: any) { toast("error", "Impor gagal", e.message); } finally { setImporting(null); }
  };

  const filtered = useMemo(() => (repos ?? []).filter((r) => !q || r.fullName.toLowerCase().includes(q.toLowerCase()) || (r.description ?? "").toLowerCase().includes(q.toLowerCase())), [repos, q]);

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <PageHeader title="GitHub" desc="Hubungkan akun GitHub: impor repositori menjadi proyek untuk dikerjakan tim AI, lalu push hasilnya langsung ke GitHub." />
      {!st ? <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
        : !st.configured ? <NotConfigured callbackUrl={st.callbackUrl} />
        : !st.account ? (
          <Card>
            <EmptyState icon={<GithubIcon className="size-8" />} title="Akun GitHub belum terhubung"
              body="Hubungkan akun GitHub agar Anda dapat mengimpor repositori dan mem-push perbaikan dari tim AI langsung ke repo Anda."
              action={<a href="/api/auth/github?mode=connect" className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg bg-fg px-4 text-sm font-medium text-bg hover:bg-fg-hover"><GithubIcon className="size-4" />Hubungkan GitHub</a>} />
          </Card>
        ) : (
          <div className="space-y-6">
            <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {st.account.avatarUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={st.account.avatarUrl} alt="" className="size-14 shrink-0 rounded-full border border-line" />
                : <span className="grid size-14 shrink-0 place-items-center rounded-full border border-line"><GithubIcon className="size-6" /></span>}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold">{st.account.name || st.account.login}</p>
                  <Badge tone="ok">Terhubung</Badge>
                  {!st.account.canPush && <Badge tone="warn">Tanpa izin push</Badge>}
                </div>
                <a href={`https://github.com/${st.account.login}`} target="_blank" rel="noopener noreferrer" className="text-sm text-muted hover:text-fg">@{st.account.login}</a>
                <p className="mt-0.5 font-mono text-[11px] text-dim">Terhubung {timeAgo(st.account.connectedAt)} · scope: {st.account.scope || "—"}</p>
              </div>
              <div className="flex gap-2">
                <a href="/api/auth/github?mode=connect" className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm hover:border-line-2"><RefreshCw className="size-3.5" />Hubungkan ulang</a>
                <Button variant="secondary" size="sm" onClick={disconnect}><Unplug className="size-3.5" />Putuskan</Button>
              </div>
            </Card>

            <PushCard projects={st.projects} repos={repos} onDone={() => { loadStatus(); loadRepos(1); }} />

            <Card className="p-0">
              <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
                <div><h2 className="font-semibold">Repositori</h2><p className="text-xs text-muted">Impor repo menjadi proyek, lalu minta Liana/Raka/Bima mengerjakannya di Chat Workspace.</p></div>
                <div className="relative sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari repo…" className="focus-ring h-9 w-full rounded-lg border border-line bg-input pl-9 pr-3 text-sm placeholder:text-dim" aria-label="Cari repo" />
                </div>
              </div>
              {!repos ? <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
                : filtered.length === 0 ? <p className="p-6 text-center text-sm text-muted">Tidak ada repositori.</p>
                : (
                  <ul className="divide-y divide-line">
                    {filtered.map((r) => (
                      <li key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="truncate font-medium hover:underline">{r.fullName}</a>
                            {r.private && <Badge><Lock className="size-2.5" />Private</Badge>}
                            {r.fork && <Badge>Fork</Badge>}
                          </div>
                          {r.description && <p className="mt-0.5 line-clamp-1 text-xs text-muted">{r.description}</p>}
                          <p className="mt-1 font-mono text-[10px] text-dim">{[r.language, r.defaultBranch, `diperbarui ${timeAgo(r.updatedAt)}`].filter(Boolean).join(" · ")}</p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button size="sm" variant="secondary" loading={importing === r.fullName} disabled={!!importing} onClick={() => importRepo(r)}><Download className="size-3.5" />Impor ke Projects</Button>
                          <a href={r.url} target="_blank" rel="noopener noreferrer" className="grid size-9 place-items-center rounded-lg border border-line text-muted hover:text-fg" aria-label="Buka di GitHub"><ExternalLink className="size-4" /></a>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              {hasMore && !q && <div className="border-t border-line p-3 text-center"><Button size="sm" variant="secondary" onClick={() => loadRepos(page + 1)}>Muat lebih banyak</Button></div>}
            </Card>
          </div>
        )}
    </div>
  );
}

function PushCard({ projects, repos, onDone }: { projects: Project[]; repos: Repo[] | null; onDone: () => void }) {
  const toast = useToast();
  const [projectId, setProjectId] = useState("");
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [repo, setRepo] = useState("");
  const [newName, setNewName] = useState("");
  const [priv, setPriv] = useState(true);
  const [branch, setBranch] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ url: string; repoUrl: string; branch: string; files: number } | null>(null);
  const pushable = (repos ?? []).filter((r) => r.canPush);
  const project = projects.find((p) => p.id === projectId);

  // pick the repo/branch the project is linked to (imported from / pushed to before)
  useEffect(() => {
    if (!project) return;
    if (project.github_repo) { setMode("existing"); setRepo(project.github_repo); setBranch(project.github_branch ?? ""); }
    if (!newName) setNewName(project.name.replace(/[^A-Za-z0-9_.-]+/g, "-").slice(0, 100));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const push = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return toast("error", "Pilih proyek terlebih dahulu");
    setBusy(true); setResult(null);
    try {
      let target = repo;
      if (mode === "new") {
        const c = await api<{ repo: { fullName: string } }>("/api/github/repos", { method: "POST", json: { name: newName, private: priv, description: `Dibuat oleh AGENT AI dari proyek ${project?.name ?? ""}` } });
        target = c.repo.fullName;
      }
      if (!target) throw new Error("Pilih repositori tujuan");
      const r = await api<{ url: string; repoUrl: string; branch: string; files: number }>("/api/github/push", { method: "POST", json: { projectId, repo: target, branch, message } });
      setResult(r); toast("success", `${r.files} file di-push ke ${target}`, `branch ${r.branch}`); onDone();
    } catch (err: any) { toast("error", "Push gagal", err.message); } finally { setBusy(false); }
  };

  return (
    <Card>
      <h2 className="font-semibold">Push proyek ke GitHub</h2>
      <p className="mb-4 text-xs text-muted">Semua file proyek dikirim sebagai satu commit. File lain di repo yang tidak ada di proyek tetap dipertahankan.</p>
      {projects.length === 0 ? <p className="text-sm text-muted">Belum ada proyek. <Link href="/projects" className="underline">Buat atau unggah proyek</Link>, atau impor repo di bawah.</p> : (
        <form onSubmit={push} className="grid gap-4 md:grid-cols-2">
          <Select label="Proyek" value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
            <option value="">— pilih proyek —</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.file_count} file){p.github_repo ? ` → ${p.github_repo}` : ""}</option>)}
          </Select>
          <Select label="Tujuan" value={mode} onChange={(e) => setMode(e.target.value as "existing" | "new")}>
            <option value="existing">Repo yang sudah ada</option>
            <option value="new">Buat repo baru</option>
          </Select>
          {mode === "existing" ? (
            <Select label="Repositori" value={repo} onChange={(e) => setRepo(e.target.value)} required>
              <option value="">{repos ? "— pilih repo —" : "Memuat repo…"}</option>
              {repo && !pushable.some((r) => r.fullName === repo) && <option value={repo}>{repo}</option>}
              {pushable.map((r) => <option key={r.id} value={r.fullName}>{r.fullName}{r.private ? " (private)" : ""}</option>)}
            </Select>
          ) : (
            <div className="flex items-end gap-3">
              <div className="flex-1"><Input label="Nama repo baru" value={newName} onChange={(e) => setNewName(e.target.value)} required pattern="[A-Za-z0-9_.\-]+" /></div>
              <label className="mb-2 flex items-center gap-2 text-xs text-muted"><Switch checked={priv} onChange={setPriv} label="Private" />Private</label>
            </div>
          )}
          <Input label="Branch (kosong = default branch)" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="main" />
          <div className="md:col-span-2"><Input label="Pesan commit" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={project ? `Update dari AGENT AI: ${project.name}` : "Pesan commit"} maxLength={500} /></div>
          <div className="flex flex-wrap items-center gap-3 md:col-span-2">
            <Button type="submit" loading={busy}><Upload className="size-4" />Push ke GitHub</Button>
            {result && <a href={result.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm underline-offset-4 hover:underline">Lihat commit di branch {result.branch}<ExternalLink className="size-3.5" /></a>}
          </div>
        </form>
      )}
    </Card>
  );
}

function NotConfigured({ callbackUrl }: { callbackUrl: string }) {
  return (
    <Card className="border-warn-line">
      <h2 className="font-semibold">Integrasi GitHub belum dikonfigurasi</h2>
      <p className="mt-1 text-sm text-muted">Admin perlu membuat GitHub OAuth App satu kali:</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted">
        <li>Buka <a className="underline" href="https://github.com/settings/developers" target="_blank" rel="noopener noreferrer">github.com/settings/developers</a> → OAuth Apps → New OAuth App.</li>
        <li>Authorization callback URL: <code className="break-all rounded bg-card-2 px-1.5 py-0.5 font-mono text-xs text-fg">{callbackUrl}</code></li>
        <li>Salin Client ID dan buat Client Secret, lalu isi <code className="font-mono text-xs text-fg">GITHUB_CLIENT_ID</code> dan <code className="font-mono text-xs text-fg">GITHUB_CLIENT_SECRET</code> di Vercel → Settings → Environment Variables, kemudian redeploy.</li>
      </ol>
    </Card>
  );
}
