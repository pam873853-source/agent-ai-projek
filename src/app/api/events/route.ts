import { getCurrentUser } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { getLiveAgents } from "@/lib/live-status";
import { getSystemStatus } from "@/lib/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Real-time channel (Server-Sent Events). Pushes system status, live worker status, notifications,
 * activity feed and session validity. Each connection lives ~50s then the browser's EventSource reconnects
 * automatically — this works on Vercel serverless without a WebSocket server.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("unauthorized", { status: 401 });
  const encoder = new TextEncoder();
  let closed = false;
  req.signal.addEventListener("abort", () => { closed = true; });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); } catch { closed = true; }
      };
      send("hello", { retry: 2000 });
      controller.enqueue(encoder.encode("retry: 2000\n\n"));
      let lastHash = "";
      const started = Date.now();
      while (!closed && Date.now() - started < 50_000) {
        try {
          const session = await one(`SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.expires_at > now() AND u.status = 'ACTIVE'`, [user.sessionId]);
          if (!session) { send("session", { valid: false }); break; }
          const [system, agents, unread, activity, running] = await Promise.all([
            getSystemStatus(),
            getLiveAgents(),
            one<{ n: number }>(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL`, [user.id]),
            query(`SELECT l.id, l.agent_id, l.level, l.message, l.created_at FROM task_logs l WHERE l.user_id = $1 ORDER BY l.id DESC LIMIT 12`, [user.id]),
            query(`SELECT id, agent_id, title, phase, progress FROM agent_tasks WHERE user_id = $1 AND status = 'RUNNING' ORDER BY started_at DESC LIMIT 10`, [user.id]),
          ]);
          const payload = { system, agents, unread: unread?.n ?? 0, activity, running };
          const hash = JSON.stringify(payload);
          if (hash !== lastHash) { lastHash = hash; send("state", payload); }
          else if (!closed) controller.enqueue(encoder.encode(`: keepalive\n\n`));
        } catch (e) {
          send("state-error", { message: (e as Error).message });
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      closed = true;
      try { controller.close(); } catch {}
    },
    cancel() { closed = true; },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" } });
}
