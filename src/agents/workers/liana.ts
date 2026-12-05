import "server-only";
import type { ChatMessage, ImagePart } from "@/lib/ai-providers";
import { readProjectFiles, treeString } from "@/lib/files";
import type { QaReport } from "@/lib/qa/static-checks";
import { formatReport } from "@/lib/qa/static-checks";
import { runAgent } from "../runner";
import type { RunContext } from "../types";

const BUDGET = 90_000;
const ENTRY = /(^|\/)(package\.json|index\.html?|app\/page\.(t|j)sx?|app\/layout\.(t|j)sx?|src\/main\.(t|j)sx?|main\.py|app\.py|index\.php|server\.(t|j)s|index\.(t|j)s|next\.config\.\w+|vite\.config\.\w+)$/;

/** Picks the most relevant files for debugging within a context budget. */
export function selectRelevantFiles(files: { path: string; content: string; is_binary: boolean }[], message: string, qa?: QaReport | null) {
  const msg = message.toLowerCase();
  const issueFiles = new Set(qa?.issues.map((i) => i.file) ?? []);
  const scored = files.filter((f) => !f.is_binary).map((f) => {
    const base = f.path.split("/").pop()!.toLowerCase();
    let s = 0;
    if (msg.includes(f.path.toLowerCase()) || msg.includes(base)) s += 100;
    if (issueFiles.has(f.path)) s += 80;
    if (ENTRY.test(f.path)) s += 20;
    if (/\.(m?[jt]sx?|py|php|html?|css|vue|svelte)$/.test(f.path)) s += 8;
    if (/(lock|\.min\.)/.test(f.path)) s -= 50;
    const words = msg.match(/[a-z_][a-z0-9_]{3,}/g) ?? [];
    for (const w of words.slice(0, 30)) if (f.content.toLowerCase().includes(w)) s += 1;
    return { f, s };
  }).sort((a, b) => b.s - a.s);
  const picked: typeof files = [];
  let used = 0;
  for (const { f } of scored) {
    if (used + f.content.length > BUDGET) continue;
    picked.push(f);
    used += f.content.length;
  }
  return picked;
}

export async function lianaFix(ctx: RunContext, o: {
  request: string; projectId?: string | null; qa?: QaReport | null; qaText?: string; images?: ImagePart[]; attachmentsText?: string;
  history?: ChatMessage[]; parentTaskId?: string | null; assignedBy?: string;
}) {
  const parts = [`Permintaan / laporan bug:\n${o.request}`];
  if (o.qaText) parts.push(`--- LAPORAN QA DARI DIMAS ---\n${o.qaText.slice(0, 12000)}`);
  else if (o.qa) parts.push(`--- HASIL STATIC ANALYSIS ---\n${formatReport(o.qa)}`);
  if (o.attachmentsText) parts.push(`--- FILE/LOG YANG DIUNGGAH ---\n${o.attachmentsText}`);
  let readCount = 0;
  if (o.projectId) {
    const files = await readProjectFiles(o.projectId);
    const picked = selectRelevantFiles(files, o.request + " " + (o.qaText ?? ""), o.qa);
    readCount = picked.length;
    parts.push(`--- STRUKTUR PROYEK ---\n${treeString(files.map((f) => f.path))}`);
    parts.push(`--- ISI FILE RELEVAN (${picked.length} file) ---\n${picked.map((f) => `\`\`\`${f.path.split(".").pop()} file=${f.path}\n${f.content}\n\`\`\``).join("\n\n")}`);
  }
  return {
    readCount,
    result: await runAgent(ctx, {
      agentId: "liana",
      title: o.qa || o.qaText ? "Memperbaiki bug dari laporan QA" : "Menganalisis & memperbaiki bug",
      assignedBy: o.assignedBy ?? "user",
      parentTaskId: o.parentTaskId,
      history: o.history,
      images: o.images,
      workingPhase: "WORKING",
      extraSystem: o.projectId
        ? "Kamu memiliki akses ke file proyek di atas. Struktur jawaban: ## Penyebab, ## Perbaikan (file lengkap dalam format file=path, hanya file yang berubah), ## Verifikasi."
        : "Struktur jawaban: ## Penyebab, ## Perbaikan (kode lengkap yang sudah diperbaiki), ## Verifikasi.",
      prompt: parts.join("\n\n"),
    }),
  };
}
