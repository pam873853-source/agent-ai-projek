import "server-only";
import { AGENT_MAP, type AgentId, type AgentStatus } from "@/config/agents";
import { PROVIDER_META, type ProviderId } from "@/config/providers";
import { generate, ProviderError, type ChatMessage, type ImagePart } from "@/lib/ai-providers";
import { getProviderKey } from "@/lib/ai-providers/keys";
import { one, query } from "@/lib/db";
import { getAgentConfig } from "./registry";
import { completeTask, createTask, failTask, logTask, recordUsage, setPhase, startTask } from "./communication";
import type { RunContext } from "./types";

export interface RunAgentOptions {
  agentId: AgentId;
  title: string;
  prompt: string;
  images?: ImagePart[];
  history?: ChatMessage[];
  assignedBy?: string;
  parentTaskId?: string | null;
  extraSystem?: string;
  /** stream tokens to the chat UI */
  stream?: boolean;
  /** persist the final output as an assistant chat message */
  saveMessage?: boolean;
  workingPhase?: AgentStatus;
  existingTaskId?: string;
  /** how many times to automatically ask the model to continue when its answer hits the output-token limit (default 2) */
  maxContinuations?: number;
}

export interface RunAgentResult { ok: boolean; text: string; taskId: string; provider?: string; model?: string; error?: string; messageId?: string; truncated?: boolean }

const CONTINUE_PROMPT = "Jawabanmu terpotong karena batas panjang output. Lanjutkan TEPAT dari karakter terakhir yang kamu tulis — jangan mengulang, jangan memberi pengantar, jangan menutup code block yang sedang terbuka kecuali memang sudah selesai.";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function saveMessage(conversationId: string, m: { role: "assistant" | "event" | "user"; agentId?: AgentId | null; taskId?: string | null; content: string; status?: string; attachments?: unknown[] }) {
  const row = await one<{ id: string }>(
    `INSERT INTO messages (conversation_id, role, agent_id, task_id, content, status, attachments) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) RETURNING id`,
    [conversationId, m.role, m.agentId ?? null, m.taskId ?? null, m.content, m.status ?? "COMPLETED", JSON.stringify(m.attachments ?? [])],
  );
  await query(`UPDATE conversations SET updated_at = now() WHERE id = $1`, [conversationId]);
  return row!.id;
}

/** Emits + persists a collaboration event (e.g. "Kelly menugaskan Raka …"). */
export async function emitEvent(ctx: RunContext, text: string, level: "INFO" | "HANDOFF" | "SUCCESS" | "WARN" | "ERROR" = "INFO", agentId?: AgentId, taskId?: string | null) {
  const id = await saveMessage(ctx.conversationId, { role: "event", agentId: agentId ?? null, taskId: taskId ?? null, content: text, status: level });
  await logTask(taskId ?? null, ctx.userId, agentId ?? null, level, text);
  ctx.emit({ type: "event", id, agentId, text, level });
}

/**
 * Runs one agent task end-to-end: task row → provider call (primary → retry → fallback) → usage log → result.
 * Status changes are written to the DB *before* they are shown, so the 3D office & dashboard mirror real work.
 */
export async function runAgent(ctx: RunContext, o: RunAgentOptions): Promise<RunAgentResult> {
  const meta = AGENT_MAP[o.agentId];
  const cfg = await getAgentConfig(o.agentId);
  const task = o.existingTaskId
    ? { id: o.existingTaskId }
    : await createTask({
        userId: ctx.userId, agentId: o.agentId, title: o.title, instruction: o.prompt, assignedBy: o.assignedBy ?? "user",
        conversationId: ctx.conversationId, projectId: ctx.projectId, parentTaskId: o.parentTaskId,
      });
  if (!o.existingTaskId) ctx.emit({ type: "task", taskId: task.id, agentId: o.agentId, status: "QUEUED", phase: "QUEUED", title: o.title });

  const fail = async (error: string) => {
    await failTask(task.id, o.agentId, error);
    await logTask(task.id, ctx.userId, o.agentId, "ERROR", error);
    ctx.emit({ type: "task", taskId: task.id, agentId: o.agentId, status: "FAILED", phase: "ERROR", title: o.title, error });
    let messageId: string | undefined;
    if (o.saveMessage !== false) {
      const content = `${cfg.name} gagal menjalankan tugas. ${error}`;
      messageId = await saveMessage(ctx.conversationId, { role: "assistant", agentId: o.agentId, taskId: task.id, content, status: "ERROR" });
      ctx.emit({ type: "message", id: messageId, agentId: o.agentId, taskId: task.id, content, status: "ERROR" });
    }
    return { ok: false, text: "", taskId: task.id, error, messageId };
  };

  if (!cfg.enabled) return fail(`${cfg.name} sedang dinonaktifkan oleh admin.`);

  const candidates: { provider: ProviderId; model: string; key: string; attempts: number }[] = [];
  const override = ctx.modelOverrides?.[o.agentId];
  if (override) {
    // model dipilih pengguna di menu chat → jadi kandidat utama
    const ok = await getProviderKey(override.provider);
    if (!ok) return fail(`NOT CONFIGURED — model pilihan ${override.provider}/${override.model} membutuhkan ${PROVIDER_META[override.provider].envKey}. Isi API key-nya di Admin Panel → API Configuration atau pilih model lain di menu chat.`);
    candidates.push({ provider: override.provider, model: override.model, key: ok, attempts: 2 });
  } else {
    const primaryKey = await getProviderKey(cfg.provider);
    if (primaryKey) candidates.push({ provider: cfg.provider, model: cfg.model, key: primaryKey, attempts: 2 });
  }
  if (cfg.fallbackProvider && cfg.fallbackModel && !(override && override.provider === cfg.fallbackProvider && override.model === cfg.fallbackModel)) {
    const fk = await getProviderKey(cfg.fallbackProvider);
    if (fk) candidates.push({ provider: cfg.fallbackProvider, model: cfg.fallbackModel, key: fk, attempts: 1 });
  }
  if (!candidates.length) {
    await query(`UPDATE agent_configs SET connection_status='NOT_CONFIGURED' WHERE agent_id=$1`, [o.agentId]);
    const need = [cfg.provider, cfg.fallbackProvider].filter(Boolean).map((p) => PROVIDER_META[p as ProviderId].envKey).join(" atau ");
    return fail(`NOT CONFIGURED — API key untuk provider ${cfg.provider}${cfg.fallbackProvider ? ` / fallback ${cfg.fallbackProvider}` : ""} belum diatur. Isi ${need} di environment variable atau di Admin Panel → API Configuration.`);
  }

  await startTask(task.id, "THINKING");
  ctx.emit({ type: "task", taskId: task.id, agentId: o.agentId, status: "RUNNING", phase: "THINKING", title: o.title });
  await logTask(task.id, ctx.userId, o.agentId, "INFO", `${cfg.name} mulai: ${o.title}`);

  const system = [cfg.systemPrompt, o.extraSystem].filter(Boolean).join("\n\n");
  const messages: ChatMessage[] = [...(o.history ?? []), { role: "user", content: o.prompt, images: o.images }];
  const errors: string[] = [];

  for (const c of candidates) {
    for (let attempt = 1; attempt <= c.attempts; attempt++) {
      if (ctx.signal?.aborted) return fail("Dibatalkan oleh pengguna");
      const started = Date.now();
      let first = true, chars = 0, lastProgress = Date.now();
      let streamed = "";
      try {
        const call = (msgs: ChatMessage[]) => generate({
          provider: c.provider, model: c.model, apiKey: c.key, system, messages: msgs, temperature: cfg.temperature,
          maxTokens: cfg.maxTokens, timeoutMs: cfg.timeoutMs, signal: ctx.signal,
          onToken: (t) => {
            streamed += t;
            chars += t.length;
            if (first) {
              first = false;
              const phase = o.workingPhase ?? "TYPING";
              setPhase(task.id, phase, 15).catch(() => {});
              ctx.emit({ type: "task", taskId: task.id, agentId: o.agentId, status: "RUNNING", phase, title: o.title, provider: c.provider, model: c.model });
            }
            if (o.stream !== false) ctx.emit({ type: "delta", taskId: task.id, agentId: o.agentId, text: t });
            if (Date.now() - lastProgress > 2500) {
              lastProgress = Date.now();
              const pct = Math.min(95, 15 + Math.round((chars / Math.max(1, cfg.maxTokens * 3.5)) * 80));
              setPhase(task.id, o.workingPhase ?? "TYPING", pct).catch(() => {});
            }
          },
        });
        let res = await call(messages);
        let full = res.text, inputTokens = res.inputTokens, outputTokens = res.outputTokens;
        // answer cut off by the output-token limit → ask the model to continue where it stopped
        for (let n = 1; res.truncated && n <= (o.maxContinuations ?? 2); n++) {
          if (ctx.signal?.aborted) break;
          ctx.emit({ type: "event", agentId: o.agentId, text: `${meta.name}: jawaban mencapai batas output, melanjutkan (bagian ${n + 1})…`, level: "INFO" });
          res = await call([...messages, { role: "assistant", content: full }, { role: "user", content: CONTINUE_PROMPT }]);
          full += res.text; inputTokens += res.inputTokens; outputTokens += res.outputTokens;
        }
        const truncated = !!res.truncated;
        await recordUsage({ userId: ctx.userId, agentId: o.agentId, taskId: task.id, provider: c.provider, model: c.model, inputTokens, outputTokens, latencyMs: Date.now() - started, success: true });
        const text = full.trim();
        if (!text) throw new ProviderError(c.provider, "Provider mengembalikan respons kosong", undefined, true);
        await query(`UPDATE agent_configs SET connection_status='CONNECTED', last_error=NULL WHERE agent_id=$1`, [o.agentId]);
        await completeTask(task.id, o.agentId, text, { provider: c.provider, model: c.model });
        await logTask(task.id, ctx.userId, o.agentId, "SUCCESS", `${cfg.name} selesai (${c.provider}/${c.model})`);
        ctx.emit({ type: "task", taskId: task.id, agentId: o.agentId, status: "COMPLETED", phase: "SUCCESS", title: o.title, provider: c.provider, model: c.model });
        let messageId: string | undefined;
        if (o.saveMessage !== false) {
          messageId = await saveMessage(ctx.conversationId, { role: "assistant", agentId: o.agentId, taskId: task.id, content: text });
          ctx.emit({ type: "message", id: messageId, agentId: o.agentId, taskId: task.id, content: text, status: "COMPLETED" });
        }
        return { ok: true, text, taskId: task.id, provider: c.provider, model: c.model, messageId, truncated };
      } catch (e) {
        const err = e instanceof ProviderError ? e : new ProviderError(c.provider, (e as Error).message, undefined, false);
        errors.push(`${c.provider}/${c.model}: ${err.message}`);
        await recordUsage({ userId: ctx.userId, agentId: o.agentId, taskId: task.id, provider: c.provider, model: c.model, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, success: false, error: err.message });
        await query(`UPDATE agent_configs SET connection_status='FAILED', last_error=$2 WHERE agent_id=$1`, [o.agentId, err.message.slice(0, 500)]);
        await logTask(task.id, ctx.userId, o.agentId, "WARN", `Percobaan ${attempt} via ${c.provider} gagal: ${err.message}`);
        if (streamed && o.stream !== false) ctx.emit({ type: "event", agentId: o.agentId, text: `${meta.name}: koneksi terputus, mencoba ulang…`, level: "WARN" });
        if (!err.retryable || attempt >= c.attempts) break;
        await sleep(1500 * attempt);
      }
    }
    if (candidates.indexOf(c) < candidates.length - 1) {
      await emitEvent(ctx, `${cfg.name} beralih ke provider fallback (${candidates[candidates.indexOf(c) + 1].provider}).`, "WARN", o.agentId, task.id);
    }
  }
  return fail(`Semua provider gagal:\n- ${errors.join("\n- ")}`);
}
