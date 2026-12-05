import { getCurrentUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { getUsageSnapshot } from "@/lib/usage-stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Real-time token/limit stream (SSE). Re-reads the database every 2s and pushes only when something changed.
 * Connections live ~50s and the browser reconnects automatically (works on Vercel serverless).
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("unauthorized", { status: 401 });
  const encoder = new TextEncoder();
  let closed = false;
  req.signal.addEventListener("abort", () => { closed = true; });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (s: string) => { if (closed) return; try { controller.enqueue(encoder.encode(s)); } catch { closed = true; } };
      write("retry: 2000\n\n");
      let lastHash = "";
      const started = Date.now();
      while (!closed && Date.now() - started < 50_000) {
        try {
          const session = await one(`SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.expires_at > now() AND u.status = 'ACTIVE'`, [user.sessionId]);
          if (!session) { write(`event: session\ndata: {"valid":false}\n\n`); break; }
          const snap = await getUsageSnapshot(user);
          const { serverTime, ...rest } = snap;
          const hash = JSON.stringify(rest);
          if (hash !== lastHash) { lastHash = hash; write(`event: usage\ndata: ${JSON.stringify(snap)}\n\n`); }
          else write(`event: tick\ndata: ${JSON.stringify({ serverTime })}\n\n`);
        } catch (e) {
          write(`event: usage-error\ndata: ${JSON.stringify({ message: (e as Error).message })}\n\n`);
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
