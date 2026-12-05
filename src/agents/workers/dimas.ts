import "server-only";
import { readProjectFiles } from "@/lib/files";
import { formatReport, runStaticChecks, type QaReport } from "@/lib/qa/static-checks";
import { checkWebsite } from "@/lib/qa/site-check";
import { createTask, logTask, setPhase, startTask } from "../communication";
import { runAgent, emitEvent } from "../runner";
import type { RunContext } from "../types";

export interface DimasResult { passed: boolean; report: QaReport | null; text: string; ok: boolean; taskId: string }

/** Runs REAL static analysis on project files, then asks Dimas' LLM to write the QA report. */
export async function dimasTestProject(ctx: RunContext, o: { projectId: string; request: string; focus?: string; parentTaskId?: string | null; assignedBy?: string; retest?: boolean }): Promise<DimasResult> {
  const title = o.retest ? "Pengujian ulang setelah perbaikan" : "Menguji proyek (static analysis + review)";
  const task = await createTask({ userId: ctx.userId, agentId: "dimas", title, instruction: o.focus ?? o.request, assignedBy: o.assignedBy ?? "user", conversationId: ctx.conversationId, projectId: o.projectId, parentTaskId: o.parentTaskId });
  await startTask(task.id, "TESTING");
  ctx.emit({ type: "task", taskId: task.id, agentId: "dimas", status: "RUNNING", phase: "TESTING", title });
  const files = await readProjectFiles(o.projectId);
  const report = runStaticChecks(files);
  await setPhase(task.id, "TESTING", 40);
  await logTask(task.id, ctx.userId, "dimas", report.passed ? "SUCCESS" : "WARN", `Static analysis: ${report.summary}`);
  await emitEvent(ctx, `Dimas menjalankan static analysis: ${report.summary}.`, report.passed ? "SUCCESS" : "WARN", "dimas", task.id);

  const res = await runAgent(ctx, {
    agentId: "dimas",
    title,
    existingTaskId: task.id,
    workingPhase: "TESTING",
    extraSystem: "Mulai laporan dengan baris persis 'VERDICT: PASS' atau 'VERDICT: FAIL'. FAIL jika ada error dari static analysis atau bug fungsional jelas pada kode. Lalu tulis laporan QA: ringkasan, daftar bug (file, baris, masalah, saran), dan checklist pengujian manual yang disarankan.",
    prompt: `Permintaan pengguna: ${o.request}\n${o.focus ? `Fokus pengujian: ${o.focus}\n` : ""}\n${formatReport(report)}\n\nDaftar file:\n${files.map((f) => `- ${f.path} (${f.size} B)`).join("\n").slice(0, 6000)}\n\nCuplikan file utama:\n${files.filter((f) => !f.is_binary).slice(0, 12).map((f) => `### ${f.path}\n${f.content.slice(0, 2500)}`).join("\n\n").slice(0, 30000)}`,
  });
  const llmFail = res.ok && /VERDICT:\s*FAIL/i.test(res.text);
  const passed = report.passed && !llmFail;
  if (!res.ok) {
    await emitEvent(ctx, `Laporan LLM Dimas tidak tersedia; hasil static analysis tetap berlaku (${report.summary}).`, "WARN", "dimas", task.id);
  }
  return { passed, report, text: res.ok ? res.text : formatReport(report), ok: res.ok, taskId: task.id };
}

/** HTTP-level website test against a public URL (SSRF-guarded). */
export async function dimasTestUrl(ctx: RunContext, o: { url: string; request: string; parentTaskId?: string | null }) {
  const task = await createTask({ userId: ctx.userId, agentId: "dimas", title: `Menguji website ${o.url}`.slice(0, 200), instruction: o.request, assignedBy: "user", conversationId: ctx.conversationId });
  await startTask(task.id, "TESTING");
  ctx.emit({ type: "task", taskId: task.id, agentId: "dimas", status: "RUNNING", phase: "TESTING", title: `Menguji ${o.url}` });
  let data: unknown;
  try {
    data = await checkWebsite(o.url);
    await emitEvent(ctx, `Dimas selesai mengambil ${o.url} dan memeriksa ${(data as { links: unknown[] }).links.length} link internal.`, "INFO", "dimas", task.id);
  } catch (e) {
    data = { error: (e as Error).message };
    await emitEvent(ctx, `Dimas gagal mengakses ${o.url}: ${(e as Error).message}`, "ERROR", "dimas", task.id);
  }
  return runAgent(ctx, {
    agentId: "dimas",
    title: `Laporan pengujian ${o.url}`.slice(0, 200),
    existingTaskId: task.id,
    workingPhase: "TESTING",
    extraSystem: "Tulis laporan QA berdasarkan data pengujian HTTP nyata berikut. Sertakan tabel ringkas, temuan, prioritas perbaikan, dan pengujian manual yang disarankan (form, login, responsif) yang belum diverifikasi otomatis.",
    prompt: `Permintaan: ${o.request}\n\nHasil pengujian otomatis (JSON):\n${JSON.stringify(data, null, 2).slice(0, 20000)}`,
  });
}
