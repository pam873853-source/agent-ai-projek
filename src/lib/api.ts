import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "@/lib/errors";
import { requireAdmin, requireUser, type SessionUser } from "@/lib/auth";
import { assertSystemAvailable } from "@/lib/system";

export function json(data: unknown, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
  if (e instanceof ZodError) {
    return json({ error: e.issues.map((i) => i.message).join(", "), code: "VALIDATION", issues: e.issues }, 400);
  }
  console.error("[api] unhandled error", e);
  return json({ error: "Terjadi kesalahan pada server" }, 500);
}

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler: authentication, maintenance enforcement and error handling. */
export function route<P = Record<string, string>>(
  handler: (req: Request, ctx: { user: SessionUser; params: P }) => Promise<Response>,
  opts: { admin?: boolean; allowPasswordChange?: boolean; skipMaintenance?: boolean } = {},
) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const user = opts.admin ? await requireAdmin() : await requireUser({ allowPasswordChange: opts.allowPasswordChange });
      if (!opts.skipMaintenance) await assertSystemAvailable(user);
      const params = (ctx?.params ? await ctx.params : {}) as P;
      return await handler(req, { user, params });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function publicRoute<P = Record<string, string>>(handler: (req: Request, ctx: { params: P }) => Promise<Response>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const params = (ctx?.params ? await ctx.params : {}) as P;
      return await handler(req, { params });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function readJson(req: Request) {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Body JSON tidak valid");
  }
}
