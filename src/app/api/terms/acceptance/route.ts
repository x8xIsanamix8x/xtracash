import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";
import { matchesPublicHost } from "@/features/preloaded-activation/server/activationOrigin";
import { isTermsVersionId } from "@/features/terms/contract";
import { acceptTermsInCore } from "@/features/terms/server/coreTerms";
import { runAuthenticatedTermsOperation } from "@/features/terms/server/termsRoute";

const MAX_BODY_BYTES = 16 * 1024;

type AcceptanceBody = Readonly<{ ok: true; versionId: string }> | Readonly<{ ok: false }>;

async function readAcceptanceBody(request: NextRequest): Promise<AcceptanceBody> {
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) return { ok: false };
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return { ok: false };
  }
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) return { ok: false };
  try {
    const body: unknown = JSON.parse(raw);
    const versionId = body && typeof body === "object" ? (body as Record<string, unknown>).versionId : undefined;
    return isTermsVersionId(versionId) ? { ok: true, versionId } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function POST(request: NextRequest) {
  if (!matchesPublicHost(
    request.headers.get("origin"),
    request.headers.get("x-forwarded-host"),
    request.headers.get("host"),
  )) {
    return authJson({ error: "forbidden_origin" }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return authJson({ error: "unsupported_media_type" }, 415);
  }
  const body = await readAcceptanceBody(request);
  if (!body.ok) return authJson({ error: "invalid_request" }, 400);

  return runAuthenticatedTermsOperation(request, (accessToken, signal) =>
    acceptTermsInCore(accessToken, body.versionId, signal));
}
