import "server-only";
import { AGENT_MAP, type AgentId } from "@/config/agents";
import type { ChatMessage, ImagePart } from "@/lib/ai-providers";
import { one, query } from "@/lib/db";
import { listProjectFiles, parseFileBlocks, readProjectFiles, safeRelativePath, treeString, upsertProjectFiles, type ParsedFile } from "@/lib/files";
import { loadUpload } from "@/lib/storage";
import { notify } from "@/lib/notifications";
import { getSetting } from "@/lib/system";
import { directRoute, routeMessage, type RouteDecision } from "./router";
import { emitEvent, runAgent, saveMessage, type RunAgentResult } from "./runner";
import type { ModelOverrides, RunContext } from "./types";
import { defaultPlan, kellyChat, kellyPlan, kellySummary } from "./workers/kelly";
import { miselDesign } from "./workers/misel";
import { rakaBuild } from "./workers/raka";
import { bimaBuild } from "./workers/bima";
import { dimasTestProject, dimasTestUrl } from "./workers/dimas";
import { lianaFix } from "./workers/liana";

export interface OrchestrateInput {
  userId: string;
  conversationId: string;
  message: string;
  agent: "auto" | AgentId;
  attachmentIds: string[];
  projectId?: string | null;
  modelOverrides?: ModelOverrides;
}

async function loadHistory(conversationId: string, limit = 12): Promise<ChatMessage[]> {
  const rows = await query<{ role: string; agent_id: string | null; content: string }>(
    `SELECT role, agent_id, content FROM (
       SELECT role, agent_id, content, created_at FROM messages WHERE conversation_id = $1 AND role IN ('user','assistant') AND status <> 'ERROR'
       ORDER BY created_at DESC LIMIT $2) t ORDER BY created_at ASC`,
    [conversationId, limit + 1],
  );
  rows.pop(); // current user message is passed separately
  const out: ChatMessage[] = [];
  for (const r of rows) {
    const content = (r.role === "assistant" && r.agent_id ? `[${r.agent_id.toUpperCase()}] ` : "") + r.content.slice(0, 4000);
    const role = r.role === "user" ? "user" : "assistant";
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += `\n\n${content}`;
    else out.push({ role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

async function ensureProject(ctx: RunContext, name: string, description: string) {
  if (ctx.projectId) return ctx.projectId;
  const p = await one<{ id: string }>(`INSERT INTO projects (user_id, name, description, source) VALUES ($1,$2,$3,'GENERATED') RETURNING id`, [ctx.userId, name, description.slice(0, 500)]);
  ctx.projectId = p!.id;
  await query(`UPDATE conversations SET project_id = $1 WHERE id = $2`, [ctx.projectId, ctx.conversationId]);
  return ctx.projectId;
}

async function saveFilesFrom(ctx: RunContext, res: RunAgentResult, agentId: AgentId, fallbackName: string, request: string, parsed?: ParsedFile[]) {
  if (!res.ok) return [];
  const files = parsed ?? parseFileBlocks(res.text);
  if (!files.length) return [];
  const projectId = await ensureProject(ctx, fallbackName, request);
  await upsertProjectFiles(projectId, files, agentId);
  await query(`UPDATE agent_tasks SET project_id = $1 WHERE id = $2`, [projectId, res.taskId]);
  const proj = await one<{ name: string }>(`SELECT name FROM projects WHERE id = $1`, [projectId]);
  ctx.emit({ type: "files", projectId, projectName: proj?.name ?? fallbackName, paths: files.map((f) => f.path), agentId });
  await emitEvent(ctx, `${AGENT_MAP[agentId].name} menyimpan ${files.length} file ke proyek "${proj?.name}".`, "SUCCESS", agentId, res.taskId);
  return files;
}

/** Attached code shown inline to non-Liana agents (Liana reads attached code in full through the project). */
const ATTACHMENT_CHARS = 60_000;
/** Tail of a log file (the newest lines are the most useful). */
const LOG_CHARS = 60_000;

/** Liana: copies uploaded code files (complete, not truncated) into the conversation's project so she can read & patch them. */
async function importCodeForLiana(ctx: RunContext, att: Awaited<ReturnType<typeof prepareAttachments>>, request: string) {
  if (!att.codeFiles.length) return [] as string[];
  const name = `bugfix-${att.codeFiles[0].path.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 40) || "project"}`;
  const projectId = await ensureProject(ctx, name, request);
  await upsertProjectFiles(projectId, att.codeFiles, null);
  const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
  await emitEvent(ctx, `File diterima utuh: ${att.codeFiles.map((f) => `${f.path} (${kb(Buffer.byteLength(f.content))})`).join(", ")}.`, "INFO", "liana");
  return att.codeFiles.map((f) => f.path);
}

async function prepareAttachments(userId: string, ids: string[]) {
  const images: ImagePart[] = [];
  const texts: string[] = [];
  const logs: string[] = [];
  const codeFiles: { path: string; content: string }[] = [];
  let zipProjectId: string | null = null;
  let hasCode = false;
  for (const id of ids) {
    const f = await loadUpload(id, userId);
    if (!f || !f.data) continue;
    if (f.kind === "IMAGE" && images.length < 4) images.push({ mimeType: f.mime_type, base64: Buffer.from(f.data).toString("base64") });
    else if (f.kind === "ZIP" && f.project_id) zipProjectId = f.project_id;
    else if (f.kind === "CODE" || f.kind === "LOG") {
      hasCode = true;
      const content = Buffer.from(f.data).toString("utf8");
      texts.push(`\`\`\`\`${f.filename.split(".").pop()} file=${f.filename}\n${content.slice(0, ATTACHMENT_CHARS)}\n\`\`\`\``);
      if (f.kind === "LOG") logs.push(`\`\`\`\`log file=${f.filename}\n${content.slice(-LOG_CHARS)}\n\`\`\`\``);
      else codeFiles.push({ path: safeRelativePath(f.filename) ?? "upload.txt", content });
    }
  }
  return { images, attachmentsText: texts.join("\n\n"), logsText: logs.join("\n\n"), codeFiles, zipProjectId, hasCode };
}

/** Entry point: routes the message, runs the agents and streams real progress events. */
export async function orchestrate(input: OrchestrateInput, emit: RunContext["emit"], signal?: AbortSignal) {
  const conv = await one<{ project_id: string | null }>(`SELECT project_id FROM conversations WHERE id = $1`, [input.conversationId]);
  const att = await prepareAttachments(input.userId, input.attachmentIds);
  let projectId = att.zipProjectId ?? input.projectId ?? conv?.project_id ?? null;
  if (projectId) {
    const owned = await one(`SELECT id FROM projects WHERE id = $1 AND user_id = $2`, [projectId, input.userId]);
    if (!owned) projectId = null;
    else await query(`UPDATE conversations SET project_id = $1 WHERE id = $2`, [projectId, input.conversationId]);
  }
  const ctx: RunContext = { userId: input.userId, conversationId: input.conversationId, projectId, emit, signal, modelOverrides: input.modelOverrides };
  const history = await loadHistory(input.conversationId);
  const settings = await getSetting<{ maxFixCycles?: number; autoMode?: boolean }>("agent_settings", {});
  if (input.agent === "auto" && settings.autoMode === false) {
    await emitEvent(ctx, "Mode Auto sedang dinonaktifkan admin. Perintah diteruskan ke Kelly tanpa pipeline tim.", "WARN");
    input = { ...input, agent: "kelly" };
  }

  const decision: RouteDecision = input.agent === "auto"
    ? routeMessage(input.message, { hasZip: !!att.zipProjectId, hasImage: att.images.length > 0, hasCode: att.hasCode, hasProject: !!projectId })
    : directRoute(input.agent);
  emit({ type: "route", intent: decision.intent, agents: decision.agents, reason: decision.reason });
  await emitEvent(ctx, `Sistem menganalisis perintah: ${decision.reason}.`, "INFO");

  const userPrompt = att.attachmentsText ? `${input.message}\n\n${att.attachmentsText}` : input.message;
  const tree = async () => (ctx.projectId ? treeString((await listProjectFiles(ctx.projectId)).map((f) => f.path)) : undefined);

  try {
    switch (decision.intent) {
      case "build_project":
        if (input.agent === "auto") return await teamBuild(ctx, input.message, history, att.images, settings.maxFixCycles ?? 1);
        break;
      case "fix": {
        const focusPaths = await importCodeForLiana(ctx, att, input.message);
        if (ctx.projectId) await emitEvent(ctx, `Liana sedang membaca file proyek…`, "INFO", "liana");
        const { result, files } = await lianaFix(ctx, { request: input.message, projectId: ctx.projectId, images: att.images, attachmentsText: att.logsText, history, focusPaths });
        const fixed = await saveFilesFrom(ctx, result, "liana", "bugfix-project", input.message, files);
        if (ctx.projectId && fixed.length && decision.agents.includes("dimas")) {
          await emitEvent(ctx, "Liana menyerahkan hasil perbaikan ke Dimas untuk pemeriksaan ulang.", "HANDOFF", "liana");
          await dimasTestProject(ctx, { projectId: ctx.projectId, request: input.message, retest: true, assignedBy: "liana", parentTaskId: result.taskId });
        }
        if (ctx.projectId && fixed.length) await emitEvent(ctx, `Hasil perbaikan siap diunduh: /api/projects/${ctx.projectId}/download`, "SUCCESS");
        return;
      }
      case "test": {
        if (decision.url) { await dimasTestUrl(ctx, { url: decision.url, request: input.message }); return; }
        if (ctx.projectId) { await dimasTestProject(ctx, { projectId: ctx.projectId, request: input.message }); return; }
        await runAgent(ctx, { agentId: "dimas", title: "Menyusun rencana pengujian", prompt: userPrompt, history, workingPhase: "TESTING",
          extraSystem: "Tidak ada URL atau file proyek yang dilampirkan, jadi tidak ada pengujian otomatis yang dijalankan. Jelaskan hal ini dengan jujur, lalu berikan rencana/skrip pengujian (mis. Playwright) dan minta pengguna mengirim URL publik atau ZIP proyek." });
        return;
      }
    }
    // single-agent routes
    const agentId = decision.agents[0];
    if (agentId === "misel") { await miselDesign(ctx, { request: userPrompt, images: att.images, history }); return; }
    if (agentId === "raka") { const r = await rakaBuild(ctx, { request: userPrompt, tree: await tree(), history, images: att.images }); await saveFilesFrom(ctx, r, "raka", "frontend-project", input.message); return; }
    if (agentId === "bima") { const r = await bimaBuild(ctx, { request: userPrompt, tree: await tree(), history }); await saveFilesFrom(ctx, r, "bima", "backend-project", input.message); return; }
    if (agentId === "liana") {
      const focusPaths = await importCodeForLiana(ctx, att, input.message);
      const { result, files } = await lianaFix(ctx, { request: input.message, projectId: ctx.projectId, images: att.images, attachmentsText: att.logsText, history, focusPaths });
      const fixed = await saveFilesFrom(ctx, result, "liana", "bugfix-project", input.message, files);
      if (ctx.projectId && fixed.length) await emitEvent(ctx, `Hasil perbaikan siap diunduh: /api/projects/${ctx.projectId}/download`, "SUCCESS");
      return;
    }
    if (agentId === "dimas") { if (ctx.projectId) await dimasTestProject(ctx, { projectId: ctx.projectId, request: input.message }); else await runAgent(ctx, { agentId: "dimas", title: "Konsultasi QA", prompt: userPrompt, history, workingPhase: "TESTING" }); return; }
    await kellyChat(ctx, userPrompt, history, att.images);
  } finally {
    await query(`UPDATE conversations SET updated_at = now() WHERE id = $1`, [input.conversationId]);
  }
}

/** Kelly-led collaboration: plan → Misel design → Raka frontend → Bima backend → Dimas QA → Liana fix → Dimas retest → Kelly report. */
async function teamBuild(ctx: RunContext, request: string, history: ChatMessage[], images: ImagePart[], maxFixCycles: number) {
  const { plan, res: planRes, fromLlm } = await kellyPlan(ctx, request, history);
  const parent = planRes.taskId;
  if (fromLlm) {
    const id = await saveMessage(ctx.conversationId, { role: "assistant", agentId: "kelly", taskId: parent, content: plan.reply });
    ctx.emit({ type: "message", id, agentId: "kelly", taskId: parent, content: plan.reply, status: "COMPLETED" });
  } else {
    await emitEvent(ctx, `Kelly tidak dapat dihubungi (${planRes.error?.split("\n")[0] ?? "respons tidak valid"}). Sistem memakai rencana pembagian tugas default.`, "WARN", "kelly", parent);
  }
  const p = fromLlm ? plan : defaultPlan(request);
  const results: string[] = [];

  await emitEvent(ctx, `Kelly menugaskan Misel untuk membuat desain UI/UX.`, "HANDOFF", "kelly", parent);
  const design = await miselDesign(ctx, { request, instruction: p.tasks.misel, images, parentTaskId: parent, assignedBy: "kelly", handoffToRaka: true });
  results.push(`MISEL (desain): ${design.ok ? "selesai" : `gagal — ${design.error}`}`);
  if (design.ok) await emitEvent(ctx, "Misel menyerahkan rancangan UI/UX kepada Raka.", "HANDOFF", "misel", design.taskId);

  await emitEvent(ctx, "Kelly menugaskan Raka untuk membuat frontend.", "HANDOFF", "kelly", parent);
  const fe = await rakaBuild(ctx, { request, instruction: p.tasks.raka, design: design.ok ? design.text : undefined, parentTaskId: parent, assignedBy: "kelly", partOfTeam: true });
  const feFiles = await saveFilesFrom(ctx, fe, "raka", p.projectName, request);
  results.push(`RAKA (frontend): ${fe.ok ? `selesai, ${feFiles.length} file` : `gagal — ${fe.error}`}`);

  if (p.needsBackend) {
    await emitEvent(ctx, "Kelly menugaskan Bima untuk membuat backend & database.", "HANDOFF", "kelly", parent);
    const pkg = ctx.projectId ? (await readProjectFiles(ctx.projectId)).find((f) => f.path === "package.json")?.content : undefined;
    const be = await bimaBuild(ctx, { request, instruction: p.tasks.bima, tree: ctx.projectId ? treeString((await listProjectFiles(ctx.projectId)).map((f) => f.path)) : undefined, frontendNotes: pkg, parentTaskId: parent, assignedBy: "kelly", partOfTeam: true });
    const beFiles = await saveFilesFrom(ctx, be, "bima", p.projectName, request);
    results.push(`BIMA (backend): ${be.ok ? `selesai, ${beFiles.length} file` : `gagal — ${be.error}`}`);
  }

  if (ctx.projectId) {
    await emitEvent(ctx, "Kelly menugaskan Dimas untuk menguji proyek.", "HANDOFF", "kelly", parent);
    let qa = await dimasTestProject(ctx, { projectId: ctx.projectId, request, focus: p.tasks.dimas, parentTaskId: parent, assignedBy: "kelly" });
    results.push(`DIMAS (QA): ${qa.passed ? "LULUS" : "menemukan masalah"} — ${qa.report?.summary}`);
    for (let cycle = 0; !qa.passed && cycle < maxFixCycles; cycle++) {
      await emitEvent(ctx, "Dimas mengirim laporan bug kepada Liana.", "HANDOFF", "dimas", qa.taskId);
      const fix = await lianaFix(ctx, { request, projectId: ctx.projectId, qa: qa.report, qaText: qa.text, parentTaskId: parent, assignedBy: "dimas" });
      const fixed = await saveFilesFrom(ctx, fix.result, "liana", p.projectName, request, fix.files);
      results.push(`LIANA (perbaikan): ${fix.result.ok ? `${fixed.length} file diperbaiki` : `gagal — ${fix.result.error}`}`);
      if (!fix.result.ok || !fixed.length) break;
      await emitEvent(ctx, "Liana selesai memperbaiki. Dimas melakukan pengujian ulang.", "HANDOFF", "liana", fix.result.taskId);
      qa = await dimasTestProject(ctx, { projectId: ctx.projectId, request, parentTaskId: parent, assignedBy: "liana", retest: true });
      results.push(`DIMAS (uji ulang): ${qa.passed ? "LULUS" : "masih ada masalah"} — ${qa.report?.summary}`);
    }
    const files = await listProjectFiles(ctx.projectId);
    results.push(`Proyek: ${files.length} file. Unduh ZIP: /api/projects/${ctx.projectId}/download`);
  } else {
    results.push("Tidak ada file proyek yang dihasilkan, sehingga pengujian otomatis tidak dijalankan.");
  }

  const summary = await kellySummary(ctx, request, results.join("\n"), parent);
  if (!summary.ok) {
    const content = `**Ringkasan sistem**\n\n${results.map((r) => `- ${r}`).join("\n")}`;
    const id = await saveMessage(ctx.conversationId, { role: "assistant", agentId: null, content });
    ctx.emit({ type: "message", id, agentId: null, taskId: null, content, status: "COMPLETED" });
  }
  const anyFail = results.some((r) => r.includes("gagal"));
  await notify(ctx.userId, anyFail ? "Pekerjaan tim selesai dengan catatan" : "Pekerjaan tim selesai", request.slice(0, 120), anyFail ? "WARN" : "SUCCESS", `/workspace?c=${ctx.conversationId}`);
}
