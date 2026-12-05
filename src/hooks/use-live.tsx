"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { AgentId, AgentStatus } from "@/config/agents";

export interface LiveAgent { id: AgentId; name: string; role: string; enabled: boolean; status: AgentStatus; taskTitle: string | null; progress: number; activeTasks: number; provider: string; model: string; connection: string }
export interface LiveState {
  connected: boolean;
  system: "ONLINE" | "MAINTENANCE" | "OFFLINE";
  agents: LiveAgent[];
  unread: number;
  activity: { id: number; agent_id: AgentId | null; level: string; message: string; created_at: string }[];
  running: { id: string; agent_id: AgentId; title: string; phase: string; progress: number }[];
}

const initial: LiveState = { connected: false, system: "ONLINE", agents: [], unread: 0, activity: [], running: [] };
const Ctx = createContext<LiveState>(initial);

/** Subscribes to /api/events (SSE). EventSource auto-reconnects after each ~50s server window. */
export function LiveProvider({ children, isAdmin }: { children: React.ReactNode; isAdmin?: boolean }) {
  const [state, setState] = useState<LiveState>(initial);
  const esRef = useRef<EventSource | null>(null);
  useEffect(() => {
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      const es = new EventSource("/api/events");
      esRef.current = es;
      es.addEventListener("state", (e) => {
        const d = JSON.parse((e as MessageEvent).data);
        setState({ connected: true, ...d });
        if (!isAdmin && d.system !== "ONLINE" && !location.pathname.startsWith("/maintenance")) location.href = "/maintenance";
      });
      es.addEventListener("session", () => { es.close(); location.href = "/login?expired=1"; });
      es.onerror = () => setState((s) => ({ ...s, connected: false }));
    };
    connect();
    return () => { stopped = true; esRef.current?.close(); };
  }, [isAdmin]);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useLive = () => useContext(Ctx);
