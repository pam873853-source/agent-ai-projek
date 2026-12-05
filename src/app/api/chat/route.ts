import { route, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { chatSchema } from "@/lib/validation/schemas";
import { orchestrate } from "@/agents/orchestrator";
import type { ModelOverrides, StreamEvent } from "@/agents/types";
import { AGENTS } from "@/config/agents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Streams real orchestration events (routing, task status, tokens, files) as Server-Sent Events. */
export const POST = route(async (req, { user }) => {
  await rateLimit(`chat:${user.id}`, 20, 60);
  const data = chatSchema.parse(await readJson(req));
  let conversationId = data.conversationId;
  let message = data.message;
  let attachments = data.attachments;
  const modelOverrides: ModelOverrides = {};
  for (const [id, o] of Object.entries(data.modelOverrides ?? {})) if (AGENTS.some((a) => a.id === id)) modelOverrides[id as keyof ModelOverrides] = o;

  if (conversationId) {
    const conv = await one(`SELECT id FROM conversations WHERE id = $1 AND user_id = $2`, [conversationId, user.id]);
    if (!conv) throw new HttpError(404, "Percakapan tidak ditemukan");
  } else {
    const title = message.replace(/\s+/g, " ").slice(0, 60) || "Percakapan baru";
    const conv = await one<{ id: string }>(`INSERT INTO conversations (user_id, title, mode, project_id) VALUES ($1,$2,$3,$4) RETURNING id`, [user.id, title, data.agent, data.projectId ?? null]);
    conversationId = conv!.id;
  }

  if (attachments.length) {
    const owned = await query(`SELECT id FROM uploaded_files WHERE id = ANY($1::uuid[]) AND user_id = $2`, [attachments, user.id]);
    attachments = owned.map((r) => r.id as string);
    await query(`UPDATE uploaded_files SET conversation_id = $1 WHERE id = ANY($2::uuid[])`, [conversationId, attachments]);
  }

  if (data.regenerate) {
    const last = await one<{ id: string; content: string; attachments: { id: string }[]; created_at: Date }>(
      `SELECT id, content, attachments, created_at FROM messages WHERE conversation_id = $1 AND role = 'user' ORDER BY created_at DESC LIMIT 1`, [conversationId],
    );
    if (!last) throw new HttpError(400, "Tidak ada pesan untuk di-regenerate");
    await query(`DELETE FROM messages WHERE conversation_id = $1 AND created_at > $2`, [conversationId, last.created_at]);
    message = last.content;
    attachments = (last.attachments ?? []).map((a) => a.id);
  } else {
    const files = attachments.length
      ? await query(`SELECT id, filename, kind, size, mime_type FROM uploaded_files WHERE id = ANY($1::uuid[])`, [attachments])
      : [];
    await query(`INSERT INTO messages (conversation_id, role, content, attachments) VALUES ($1,'user',$2,$3::jsonb)`, [conversationId, message, JSON.stringify(files)]);
  }
  const conv = await one<{ title: string }>(`SELECT title FROM conversations WHERE id = $1`, [conversationId]);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (e: StreamEvent) => {
        if (!open) return;
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { open = false; }
      };
      const ping = setInterval(() => { if (open) try { controller.enqueue(encoder.encode(`: ping\n\n`)); } catch { open = false; } }, 15000);
      emit({ type: "conversation", id: conversationId!, title: conv?.title ?? "Percakapan" });
      try {
        await orchestrate({ userId: user.id, conversationId: conversationId!, message, agent: data.agent, attachmentIds: attachments, projectId: data.projectId, modelOverrides }, emit);
      } catch (e) {
        console.error("[chat] orchestration failed", e);
        emit({ type: "error", message: (e as Error).message || "Orkestrasi gagal" });
      } finally {
        clearInterval(ping);
        emit({ type: "done" });
        open = false;
        try { controller.close(); } catch {}
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" },
  });
});
