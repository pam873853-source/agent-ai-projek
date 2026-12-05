import { route, json } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { runAgent } from "@/agents/runner";
import { parseFileBlocks, upsertProjectFiles } from "@/lib/files";
import type { AgentId } from "@/config/agents";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Retry system: re-runs a failed task with the same agent & instruction (primary → fallback provider). */
export const POST = route<{ id: string }>(async (_req, { user, params }) => {
  await rateLimit(`retry:${user.id}`, 10, 60);
  const t = await one<{ id: string; agent_id: AgentId; title: string; instruction: string; status: string; conversation_id: string | null; project_id: string | null }>(
    `SELECT id, agent_id, title, instruction, status, conversation_id, project_id FROM agent_tasks WHERE id = $1 AND user_id = $2`, [params.id, user.id]);
  if (!t) throw new HttpError(404, "Tugas tidak ditemukan");
  if (t.status !== "FAILED") throw new HttpError(400, "Hanya tugas yang gagal yang dapat diulang");
  if (!t.conversation_id) throw new HttpError(400, "Tugas tidak terhubung ke percakapan");
  const res = await runAgent(
    { userId: user.id, conversationId: t.conversation_id, projectId: t.project_id, emit: () => {} },
    { agentId: t.agent_id, title: `Ulangi: ${t.title}`.slice(0, 200), prompt: t.instruction, assignedBy: "retry", parentTaskId: t.id },
  );
  let files = 0;
  if (res.ok && t.project_id) {
    const parsed = parseFileBlocks(res.text);
    await upsertProjectFiles(t.project_id, parsed, t.agent_id);
    files = parsed.length;
  }
  return json({ ok: res.ok, taskId: res.taskId, error: res.error, files });
});
