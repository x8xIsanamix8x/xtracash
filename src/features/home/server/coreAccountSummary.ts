import "server-only";

import { getServerCoreApiBaseUrl } from "@/config/serverCoreApi";

import { parseCoreCycle, parseNewBusinessHomeData } from "../newBusinessValidation";
import type { HomeCycle, NewBusinessHomeData } from "../newBusinessTypes";

export type CoreAccountSummaryErrorType =
  | "configuration"
  | "http"
  | "network"
  | "protocol";

export class CoreAccountSummaryError extends Error {
  readonly type: CoreAccountSummaryErrorType;
  readonly status: number | null;

  constructor(type: CoreAccountSummaryErrorType, status: number | null = null) {
    super(type);
    this.name = "CoreAccountSummaryError";
    this.type = type;
    this.status = status;
  }
}

function getSummaryEndpoint(lineaId?: string | null): string {
  const configuration = getServerCoreApiBaseUrl();
  if (!configuration.ok) {
    throw new CoreAccountSummaryError("configuration");
  }

  const base = `${configuration.baseUrl}/api/impulsate-movil/resumen`;
  return lineaId ? `${base}?lineaId=${encodeURIComponent(lineaId)}` : base;
}

/**
 * El corte de TCP (IMOV-619) sale del estado de cuenta del Core. Es complementario: si falla, el Home se muestra igual
 * sin el corte en vez de caerse entero.
 */
async function getCycleFromCore(accessToken: string, signal: AbortSignal): Promise<HomeCycle | null> {
  const configuration = getServerCoreApiBaseUrl();
  if (!configuration.ok) return null;
  try {
    const response = await fetch(`${configuration.baseUrl}/api/impulsate-movil/estado-cuenta?size=1`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return typeof body === "object" && body !== null ? parseCoreCycle((body as { corte?: unknown }).corte) : null;
  } catch {
    return null;
  }
}

export async function getAccountSummaryFromCore(
  accessToken: string,
  signal: AbortSignal,
  lineaId?: string | null,
): Promise<NewBusinessHomeData> {
  let response: Response;

  try {
    response = await fetch(getSummaryEndpoint(lineaId), {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
  } catch (error) {
    if (error instanceof CoreAccountSummaryError) throw error;
    throw new CoreAccountSummaryError("network");
  }

  if (!response.ok) {
    throw new CoreAccountSummaryError("http", response.status);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new CoreAccountSummaryError("protocol");
  }

  const summary = parseNewBusinessHomeData(body);
  if (summary === null) throw new CoreAccountSummaryError("protocol");
  const cycle = await getCycleFromCore(accessToken, signal);
  return cycle ? { ...summary, cycle } : summary;
}
