import { isTermsVersionId } from "../contract";

export type TermsServiceErrorType =
  | "unauthenticated"
  | "version_outdated"
  | "unavailable";

/** Error del cliente del BFF de términos, reducido a lo que la pantalla necesita decidir. */
export class TermsServiceError extends Error {
  readonly type: TermsServiceErrorType;

  constructor(type: TermsServiceErrorType) {
    super(type);
    this.name = "TermsServiceError";
    this.type = type;
  }
}

export type CurrentTerms = Readonly<{ versionId: string; version: string; text: string }>;

async function request(path: string, init: RequestInit, signal: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, cache: "no-store", credentials: "same-origin", signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new TermsServiceError("unavailable");
  }

  if (response.status === 401) throw new TermsServiceError("unauthenticated");
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    throw new TermsServiceError("unavailable");
  }
  if (response.status === 409 && (body as { error?: unknown } | null)?.error === "version_outdated") {
    throw new TermsServiceError("version_outdated");
  }
  if (!response.ok || !body || typeof body !== "object") throw new TermsServiceError("unavailable");
  return body;
}

/** Si el cliente tiene términos pendientes. */
export async function fetchTermsPending(signal: AbortSignal): Promise<boolean> {
  const body = await request("/api/terms/status", {}, signal) as { pending?: unknown };
  if (typeof body.pending !== "boolean") throw new TermsServiceError("unavailable");
  return body.pending;
}

/** La versión vigente que le rige al cliente, con su texto completo. */
export async function fetchCurrentTerms(signal: AbortSignal): Promise<CurrentTerms> {
  return readCurrentTerms(await request("/api/terms/current", {}, signal));
}

/** La versión general vigente sin sesión: la que ven el registro y la activación (core spec 020, D-09). */
export async function fetchPublicTerms(signal: AbortSignal): Promise<CurrentTerms> {
  return readCurrentTerms(await request("/api/terms/public", {}, signal));
}

function readCurrentTerms(response: unknown): CurrentTerms {
  const body = response as Record<string, unknown>;
  if (
    !isTermsVersionId(body.versionId)
    || typeof body.version !== "string" || !body.version
    || typeof body.text !== "string" || !body.text
  ) {
    throw new TermsServiceError("unavailable");
  }
  return { versionId: body.versionId, version: body.version, text: body.text };
}

const PDF_FILE_NAME = /filename="(terminos-y-condiciones[0-9A-Za-z-]*\.pdf)"/;

/** El PDF de los términos vigentes (core D-17) con el nombre de archivo que manda el BFF. */
export async function fetchTermsPdf(signal: AbortSignal): Promise<Readonly<{ blob: Blob; fileName: string }>> {
  let response: Response;
  try {
    response = await fetch("/api/terms/public/pdf", { cache: "no-store", credentials: "omit", signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new TermsServiceError("unavailable");
  }
  if (!response.ok || !(response.headers.get("content-type") ?? "").startsWith("application/pdf")) {
    throw new TermsServiceError("unavailable");
  }
  const blob = await response.blob();
  if (!blob.size) throw new TermsServiceError("unavailable");
  const fileName = PDF_FILE_NAME.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "terminos-y-condiciones.pdf";
  return { blob, fileName };
}

/** Registra la aceptación de la versión que se mostró. */
export async function acceptTerms(versionId: string, signal: AbortSignal): Promise<void> {
  const body = await request("/api/terms/acceptance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ versionId }),
  }, signal) as { accepted?: unknown };
  if (body.accepted !== true) throw new TermsServiceError("unavailable");
}
