import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, type ApiErrorCode } from "@anywhen/contracts";

const STATUS: Record<ApiErrorCode, number> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  rate_limited: 429,
  plan_required: 402,
  budget_exceeded: 402,
  provider_unavailable: 503,
  internal: 500,
};

/** Erreur métier d'une route d'API : rendue au format unique `{ error: { code, message } }` (§11). */
export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function errorResponse(code: ApiErrorCode, message: string, details?: unknown) {
  return NextResponse.json(apiError(code, message, details), { status: STATUS[code] });
}

/** Enveloppe une route : toute exception devient une erreur au format unique, sans fuite de détail interne. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e.code, e.message, e.details);
    console.error("[api]", e);
    return errorResponse("internal", "Erreur interne");
  }
}

/** Empreinte de l'adresse IP (jamais l'adresse en clair) pour la limitation de débit. */
export function clientFingerprint(req: Request): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`anywhen:${ip}`).digest("hex").slice(0, 32);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
