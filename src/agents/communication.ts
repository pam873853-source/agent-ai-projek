import "server-only";
import type { AgentId, AgentStatus } from "@/config/agents";
import { one, query } from "@/lib/db";

/** Internal agent bus: every assignment, hand-off and status change is persisted, so UI state reflects real work. */

export interface TaskRow { id: string; agent_id: AgentId; status: string; title: string }

export async function createTask(input: {
  userId: string; agentId: AgentId; title: string; instruction: string; assignedBy: string;
  conversationId?: string | null; projectId?: string | null; parentTaskId?: string | null;
}) {
  return (await one<TaskRow>(
    `INSERT INTO agent_tasks (user_id, agent_id, title, instruction, assigned_by, conversation_id, project_id, parent_task_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, agent_id, status, title`,
    [input.userId, input.agentId, input.title.slice(0, 200), input.instruction, input.assignedBy,
      input.conversationId ?? null, input.projectId ?? null, input.parentTaskId ?? null],
  ))!;
}

export async function startTask(taskId: string, phase: AgentStatus = "THINKING") {
  await query(
    `UPDATE agent_tasks SET status='RUNNING', phase=$2, progress=GREATEST(progress,5), attempts=attempts+1, started_at=COALESCE(started_at, now()) WHERE id=$1`,
    [taskId, phase],
  );
}

export async function setPhase(taskId: string, phase: AgentStatus, progress?: number) {
  await query(`UPDATE agent_tasks SET phase=$2, progress=COALESCE($3, progress) WHERE id=$1`, [taskId, phase, progress ?? null]);
}

export async function completeTask(taskId: string, agentId: AgentId, result: string, meta: { provider?: string; model?: string }) {
  await query(
    `UPDATE agent_tasks SET status='COMPLETED', phase='SUCCESS', progress=100, result=$2, error=NULL, provider_used=$3, model_used=$4, completed_at=now() WHERE id=$1`,
    [taskId, result.slice(0, 200_000), meta.provider ?? null, meta.model ?? null],
  );
  await query(`UPDATE agents SET last_status='SUCCESS', last_status_at=now() WHERE id=$1`, [agentId]);
}

export async function failTask(taskId: string, agentId: AgentId, error: string) {
  await query(`UPDATE agent_tasks SET status='FAILED', phase='ERROR', error=$2, completed_at=now() WHERE id=$1`, [taskId, error.slice(0, 4000)]);
  await query(`UPDATE agents SET last_status='ERROR', last_status_at=now() WHERE id=$1`, [agentId]);
}

export async function logTask(taskId: string | null, userId: string, agentId: AgentId | null, level: string, message: string) {
  await query(`INSERT INTO task_logs (task_id, user_id, agent_id, level, message) VALUES ($1,$2,$3,$4,$5)`, [
    taskId, userId, agentId, level, message.slice(0, 2000),
  ]);
}

export async function recordUsage(u: {
  userId: string; agentId: AgentId; taskId: string | null; provider: string; model: string;
  inputTokens: number; outputTokens: number; latencyMs: number; success: boolean; error?: string;
}) {
  await query(
    `INSERT INTO api_usage (user_id, agent_id, task_id, provider, model, input_tokens, output_tokens, latency_ms, success, error)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [u.userId, u.agentId, u.taskId, u.provider, u.model, u.inputTokens, u.outputTokens, u.latencyMs, u.success, u.error?.slice(0, 1000) ?? null],
  );
}

/** Marks tasks that were left RUNNING by a crashed/killed function as FAILED (so status never lies). */
export async function reapStaleTasks() {
  await query(
    `UPDATE agent_tasks SET status='FAILED', phase='ERROR', error='Proses terhenti (timeout server)', completed_at=now()
      WHERE status IN ('RUNNING','QUEUED') AND created_at < now() - interval '15 minutes'`,
  );
}
