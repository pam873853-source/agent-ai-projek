import type { AgentId, AgentStatus } from "@/config/agents";
import type { ProviderId } from "@/config/providers";
import type { Intent } from "./router";

export type StreamEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "route"; intent: Intent; agents: AgentId[]; reason: string }
  | { type: "task"; taskId: string; agentId: AgentId; status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED"; phase: AgentStatus; title: string; error?: string; provider?: string; model?: string }
  | { type: "delta"; taskId: string; agentId: AgentId; text: string }
  | { type: "event"; id?: string; agentId?: AgentId; text: string; level: "INFO" | "HANDOFF" | "SUCCESS" | "WARN" | "ERROR" }
  | { type: "message"; id: string; agentId: AgentId | null; taskId: string | null; content: string; status: string }
  | { type: "files"; projectId: string; projectName: string; paths: string[]; agentId?: AgentId }
  | { type: "error"; message: string }
  | { type: "done" };

export interface RunContext {
  userId: string;
  conversationId: string;
  projectId: string | null;
  emit: (e: StreamEvent) => void;
  signal?: AbortSignal;
  /** model pilihan pengguna per agent; menggantikan provider/model utama dari Admin Panel */
  modelOverrides?: ModelOverrides;
}

export type ModelOverrides = Partial<Record<AgentId, { provider: ProviderId; model: string }>>;
