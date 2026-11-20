import "server-only";

import { getServerCoreApiBaseUrl } from "@/config/serverCoreApi";

import { isTermsVersionId } from "../contract";

export type CoreTermsErrorType = "configuration" | "http" | "network" | "protocol";

/** Error de una llamada a los términos de Core; `code` es el `codigo` del ProblemDetail si vino. */
export class CoreTermsError extends Error {
  readonly type: CoreTermsErrorType;
  readonly status: number | null;
  readonly code: string | null;

  constructor(type: CoreTermsErrorType, status: number | null = null, code: string | null = null) {
    super(type);
    this.name = "CoreTermsError";
    this.type = type;
    this.status = status;
    this.code = code;
  }
}

export type CurrentTerms = Readonly<{ versionId: string; version: string; text: string }>;

const MAX_VERSION_LENGTH = 20;

function endpoint(pathname: string): string {
  const configuration = getServerCoreApiBaseUrl();
  if (!configuration.ok) throw new CoreTermsError("configuration");
  return `${configuration.baseUrl}${pathname}`;
}

async function readCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object") {
      const code = (body as Record<string, unknown>).codigo;
      if (typeof code === "string") return code;
    }
  } catch {
    // Cuerpo vacío o no JSON: el estado HTTP basta.
  }
  return null;
}

async function call(pathname: string, init: RequestInit, signal: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(endpoint(pathname), { ...init, cache: "no-store", signal });
  } catch (error) {
    if (error instanceof CoreTermsError) throw error;
    throw new CoreTermsError("network");
  }

  if (!response.ok) throw new CoreTermsError("http", response.status, await readCode(response));

  try {
    return await response.json();
  } catch {
    throw new CoreTermsError("protocol", response.status);
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** `GET /api/terminos/estado` → si el cliente tiene términos pendientes. */
export async function getTermsStatusFromCore(accessToken: string, signal: AbortSignal): Promise<boolean> {
  const body = record(await call("/api/terminos/estado", {
    headers: { Authorization: `Bearer ${accessToken}` },
  }, signal));
  if (!body || typeof body.terminosPendientes !== "boolean") throw new CoreTermsError("protocol");
  return body.terminosPendientes;
}

/** `GET /api/terminos/vigentes` → la versión que le rige al cliente, con su texto completo. */
export async function getCurrentTermsFromCore(accessToken: string, signal: AbortSignal): Promise<CurrentTerms> {
  return readCurrentTerms(await call("/api/terminos/vigentes", {
    headers: { Authorization: `Bearer ${accessToken}` },
  }, signal));
}

/**
 * `GET /api/terminos/general/vigente` → la versión general vigente sin sesión (core spec 020, D-09): la que muestran el
 * registro y la activación y la que queda en la constancia del alta.
 */
export async function getPublicTermsFromCore(signal: AbortSignal): Promise<CurrentTerms> {
  return readCurrentTerms(await call("/api/terminos/general/vigente", {}, signal));
}

function readCurrentTerms(response: unknown): CurrentTerms {
  const body = record(response);
  if (
    !body
    || !isTermsVersionId(body.versionId)
    || typeof body.version !== "string" || !body.version.trim() || body.version.length > MAX_VERSION_LENGTH
    || typeof body.texto !== "string" || !body.texto.trim()
  ) {
    throw new CoreTermsError("protocol");
  }
  return { versionId: body.versionId, version: body.version, text: body.texto };
}

/** `POST /api/terminos/aceptacion` → registra (o confirma, si ya estaba) la aceptación de esa versión. */
export async function acceptTermsInCore(
  accessToken: string,
  versionId: string,
  signal: AbortSignal,
): Promise<{ accepted: true }> {
  const body = record(await call("/api/terminos/aceptacion", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ versionId }),
  }, signal));
  if (!body || body.versionId !== versionId) throw new CoreTermsError("protocol");
  return { accepted: true };
}
