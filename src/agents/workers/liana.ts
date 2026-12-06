import "server-only";
import type { ChatMessage, ImagePart } from "@/lib/ai-providers";
import { readProjectFiles, treeString, type ParsedFile } from "@/lib/files";
import { applyPatch, excerptAround, parseAgentEdits, type PatchHunk } from "@/lib/patches";
import type { QaReport } from "@/lib/qa/static-checks";
import { formatReport, runStaticChecks } from "@/lib/qa/static-checks";
import { emitEvent, runAgent, type RunAgentResult } from "../runner";
import type { RunContext } from "../types";

/** How many characters of project source Liana reads per task (~4 chars ≈ 1 token). 400k ≈ 100k tokens. */
const BUDGET = Number(process.env.LIANA_CONTEXT_CHARS ?? 400_000);
/** Files larger than this are edited with SEARCH/REPLACE patches instead of being re-typed in full. */
export const LARGE_FILE_CHARS = Number(process.env.LIANA_PATCH_THRESHOLD ?? 12_000);
const ENTRY = /(^|\/)(package\.json|index\.html?|app\/page\.(t|j)sx?|app\/layout\.(t|j)sx?|src\/main\.(t|j)sx?|main\.py|app\.py|index\.php|server\.(t|j)s|index\.(t|j)s|next\.config\.\w+|vite\.config\.\w+)$/;

type PFile = { path: string; content: string; is_binary: boolean };

/** Picks the most relevant files for debugging within a context budget. Focus files (uploaded / named) are always read in full. */
export function selectRelevantFiles(files: PFile[], message: string, qa?: QaReport | null, focusPaths: string[] = [], budget = BUDGET) {
  const msg = message.toLowerCase();
  const focus = new Set(focusPaths);
  const issueFiles = new Set(qa?.issues.map((i) => i.file) ?? []);
  const scored = files.filter((f) => !f.is_binary).map((f) => {
    const base = f.path.split("/").pop()!.toLowerCase();
    let s = 0;
    if (focus.has(f.path)) s += 1000;
    if (msg.includes(f.path.toLowerCase()) || msg.includes(base)) s += 100;
    if (issueFiles.has(f.path)) s += 80;
    if (ENTRY.test(f.path)) s += 20;
    if (/\.(m?[jt]sx?|py|php|html?|css|vue|svelte)$/.test(f.path)) s += 8;
    if (/(lock|\.min\.)/.test(f.path)) s -= 50;
    const words = msg.match(/[a-z_][a-z0-9_]{3,}/g) ?? [];
    for (const w of words.slice(0, 30)) if (f.content.toLowerCase().includes(w)) s += 1;
    return { f, s };
  }).sort((a, b) => b.s - a.s);
  const picked: PFile[] = [];
  let used = 0;
  for (const { f } of scored) {
    if (!focus.has(f.path) && used + f.content.length > budget) continue;
    picked.push(f);
    used += f.content.length;
  }
  return picked;
}

const PATCH_RULES = (large: string[]) => `
ATURAN EDIT FILE BESAR — file berikut terlalu besar untuk ditulis ulang: ${large.map((p) => `\`${p}\``).join(", ")}.
Untuk file-file itu JANGAN menulis ulang file lengkap. Kirim HANYA bagian yang diubah dengan blok SEARCH/REPLACE, contoh:
\`\`\`html file=index.html
<<<<<<< SEARCH
baris asli yang disalin PERSIS dari file (termasuk spasi/indentasi), cukup 2–8 baris agar unik
=======
baris pengganti yang sudah diperbaiki
>>>>>>> REPLACE
\`\`\`
- Boleh banyak pasangan SEARCH/REPLACE dalam satu blok, berurutan dari atas ke bawah file.
- Isi SEARCH harus benar-benar ada di file dan unik; jangan memakai "..." atau meringkas kode.
- Untuk menghapus kode, kosongkan bagian setelah =======.
- Sistem akan menerapkan patch ke file asli dan menyimpan file LENGKAP hasil perbaikan, jadi tidak ada bagian file yang hilang.
File kecil lain (di bawah ${Math.round(LARGE_FILE_CHARS / 1000)} KB) boleh ditulis lengkap seperti biasa.`;

const ANALYSIS_RULES = `
Cara kerja yang WAJIB:
1. Baca SELURUH isi file yang diberikan (bukan hanya bagian awal) dan hasil static analysis.
2. Cari semua bug nyata: error sintaks, variabel/fungsi tidak terdefinisi, typo nama, selector/id yang tidak cocok, event listener salah, logika async/await, null/undefined, scope, tag HTML tidak tertutup, CSS rusak, link/asset salah, masalah responsif & aksesibilitas yang berdampak.
3. Untuk setiap bug sebutkan: file, baris/potongan kode, penyebab, dan dampaknya.
4. Perbaiki SEMUA bug tersebut, jangan menghapus fitur atau konten yang tidak bermasalah, jangan meringkas file.
Struktur jawaban: ## Daftar Bug (tabel/daftar bernomor), ## Perbaikan (blok kode file=path), ## Verifikasi.`;

export interface LianaOutput { readCount: number; result: RunAgentResult; files: ParsedFile[] }

export async function lianaFix(ctx: RunContext, o: {
  request: string; projectId?: string | null; qa?: QaReport | null; qaText?: string; images?: ImagePart[]; attachmentsText?: string;
  history?: ChatMessage[]; parentTaskId?: string | null; assignedBy?: string; focusPaths?: string[];
}): Promise<LianaOutput> {
  const parts = [`Permintaan / laporan bug:\n${o.request}`];
  if (o.qaText) parts.push(`--- LAPORAN QA DARI DIMAS ---\n${o.qaText.slice(0, 12000)}`);
  else if (o.qa) parts.push(`--- HASIL STATIC ANALYSIS ---\n${formatReport(o.qa)}`);
  if (o.attachmentsText) parts.push(`--- FILE/LOG YANG DIUNGGAH ---\n${o.attachmentsText}`);

  let all: PFile[] = [];
  let picked: PFile[] = [];
  let before: QaReport | null = null;
  const large: string[] = [];
  if (o.projectId) {
    all = await readProjectFiles(o.projectId);
    picked = selectRelevantFiles(all, o.request + " " + (o.qaText ?? ""), o.qa, o.focusPaths);
    for (const f of picked) if (f.content.length > LARGE_FILE_CHARS) large.push(f.path);
    before = runStaticChecks(all);
    if (!o.qa && !o.qaText) parts.push(`--- HASIL STATIC ANALYSIS OTOMATIS (nyata, dari parser) ---\n${formatReport(before)}`);
    parts.push(`--- STRUKTUR PROYEK ---\n${treeString(all.map((f) => f.path))}`);
    parts.push(`--- ISI FILE RELEVAN (${picked.length} file, dibaca utuh) ---\n${picked.map((f) => `\`\`\`\`${f.path.split(".").pop()} file=${f.path}\n${f.content}\n\`\`\`\``).join("\n\n")}`);
    const kb = Math.round(picked.reduce((n, f) => n + f.content.length, 0) / 1024);
    await emitEvent(ctx, `Liana membaca ${picked.length} file secara utuh (${kb} KB)${before.errors ? ` — static analysis menemukan ${before.errors} error, ${before.warnings} warning` : ""}.`, "INFO", "liana");
  }

  const extraSystem = [
    o.projectId ? "Kamu memiliki akses ke file proyek di atas." : "",
    ANALYSIS_RULES,
    large.length ? PATCH_RULES(large) : "Tulis file hasil perbaikan secara LENGKAP dalam format file=path (hanya file yang berubah).",
  ].filter(Boolean).join("\n");

  const result = await runAgent(ctx, {
    agentId: "liana",
    title: o.qa || o.qaText ? "Memperbaiki bug dari laporan QA" : "Menganalisis & memperbaiki bug",
    assignedBy: o.assignedBy ?? "user",
    parentTaskId: o.parentTaskId,
    history: o.history,
    images: o.images,
    workingPhase: "WORKING",
    maxContinuations: 3,
    extraSystem,
    prompt: parts.join("\n\n"),
  });
  if (!result.ok) return { readCount: picked.length, result, files: [] };

  const files = await applyEdits(ctx, result, all, o.parentTaskId ?? result.taskId);

  // real verification: re-run the parser-based checks on the patched project
  if (before && files.length) {
    const changed = new Map(files.map((f) => [f.path, f.content]));
    const merged = [...all.map((f) => ({ ...f, content: changed.get(f.path) ?? f.content })), ...files.filter((f) => !all.some((a) => a.path === f.path)).map((f) => ({ ...f, is_binary: false }))];
    const after = runStaticChecks(merged);
    const inChanged = (r: QaReport) => r.issues.filter((i) => changed.has(i.file) && i.severity === "error").length;
    const b = inChanged(before), a = inChanged(after);
    await emitEvent(ctx, `Verifikasi otomatis: error terdeteksi di file yang diperbaiki ${b} → ${a}.${a ? " Sisa: " + after.issues.filter((i) => changed.has(i.file) && i.severity === "error").slice(0, 5).map((i) => `${i.file}${i.line ? ":" + i.line : ""} ${i.message}`).join("; ") : ""}`, a > b ? "WARN" : "SUCCESS", "liana", result.taskId);
  }
  return { readCount: picked.length, result, files };
}

/** Turns Liana's answer into complete files: full blocks are taken as-is, SEARCH/REPLACE patches are applied to the originals. */
async function applyEdits(ctx: RunContext, result: RunAgentResult, all: PFile[], parentTaskId: string): Promise<ParsedFile[]> {
  const originals = new Map(all.map((f) => [f.path, f.content]));
  const out = new Map<string, ParsedFile>();
  const { files, patches } = parseAgentEdits(result.text);

  for (const f of files) {
    const orig = originals.get(f.path);
    // guard: a big file "rewritten" into a much smaller one almost always means the model cut it short
    if (orig && orig.length > LARGE_FILE_CHARS && f.content.length < orig.length * 0.6) {
      await emitEvent(ctx, `Liana menulis ulang ${f.path} jauh lebih pendek (${kb(f.content)} dari ${kb(orig)}). Disimpan TIDAK dilakukan agar isi file asli tidak hilang — gunakan mode patch.`, "WARN", "liana", result.taskId);
      continue;
    }
    out.set(f.path, f);
  }

  const failedAll: { path: string; hunk: PatchHunk }[] = [];
  for (const p of patches) {
    const base = out.get(p.path)?.content ?? originals.get(p.path);
    if (base == null) { p.hunks.forEach((hunk) => failedAll.push({ path: p.path, hunk })); continue; }
    const r = applyPatch(base, p.hunks);
    if (r.applied) out.set(p.path, { path: p.path, content: r.content, language: p.path.split(".").pop() ?? "" });
    r.failed.forEach((hunk) => failedAll.push({ path: p.path, hunk }));
    await emitEvent(ctx, `Liana menerapkan ${r.applied}/${p.hunks.length} perubahan ke ${p.path} (${kb(base)} → ${kb(r.content)}, file tetap utuh).`, r.failed.length ? "WARN" : "SUCCESS", "liana", result.taskId);
  }

  // one automatic repair round for hunks whose SEARCH text didn't match the file
  if (failedAll.length) {
    const blocks = failedAll.slice(0, 15).map(({ path, hunk }, i) => {
      const cur = out.get(path)?.content ?? originals.get(path) ?? "";
      const ex = excerptAround(cur, hunk.search);
      return `### Patch gagal #${i + 1} — ${path}\nSEARCH yang tidak ditemukan:\n\`\`\`\`\n${hunk.search.slice(0, 3000)}\n\`\`\`\`\nREPLACE yang diinginkan:\n\`\`\`\`\n${hunk.replace.slice(0, 3000)}\n\`\`\`\`\n${ex ? `Isi file ASLI di sekitar lokasi tersebut (${ex.range}):\n\`\`\`\`\n${ex.text}\n\`\`\`\`` : "Lokasi tidak ditemukan otomatis."}`;
    }).join("\n\n");
    await emitEvent(ctx, `${failedAll.length} patch tidak cocok dengan isi file, Liana menyesuaikan ulang…`, "INFO", "liana", result.taskId);
    const retry = await runAgent(ctx, {
      agentId: "liana", title: "Menyesuaikan patch yang gagal diterapkan", assignedBy: "liana", parentTaskId, workingPhase: "WORKING", saveMessage: false,
      extraSystem: PATCH_RULES([...new Set(failedAll.map((f) => f.path))]) + "\nJawab HANYA dengan blok SEARCH/REPLACE yang sudah dibetulkan, tanpa penjelasan.",
      prompt: `Patch berikut gagal karena teks SEARCH tidak persis sama dengan isi file. Tulis ulang patch tersebut dengan SEARCH yang disalin PERSIS dari potongan file asli.\n\n${blocks}`,
    });
    if (retry.ok) {
      let fixed = 0;
      for (const p of parseAgentEdits(retry.text).patches) {
        const base = out.get(p.path)?.content ?? originals.get(p.path);
        if (base == null) continue;
        const r = applyPatch(base, p.hunks);
        if (r.applied) { out.set(p.path, { path: p.path, content: r.content, language: p.path.split(".").pop() ?? "" }); fixed += r.applied; }
      }
      await emitEvent(ctx, `Penyesuaian ulang: ${fixed}/${failedAll.length} patch berhasil diterapkan.`, fixed < failedAll.length ? "WARN" : "SUCCESS", "liana", result.taskId);
    }
  }

  if (result.truncated) await emitEvent(ctx, "Jawaban Liana tetap terpotong setelah dilanjutkan. Naikkan Max tokens Liana di Admin Panel → Manage Agents bila perlu.", "WARN", "liana", result.taskId);
  return [...out.values()];
}

const kb = (s: string) => `${(Buffer.byteLength(s) / 1024).toFixed(1)} KB`;
