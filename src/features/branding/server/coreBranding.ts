import "server-only";

import { getServerCoreApiBaseUrl } from "@/config/serverCoreApi";

import {
  COMPANY_LOGO_CONTENT_TYPES,
  COMPANY_LOGO_MAX_BYTES,
  matchesImageSignature,
  parseCompanyBranding,
  type CompanyBranding,
} from "../contract";

export type CoreBrandingErrorType = "configuration" | "network" | "http" | "protocol" | "too_large";

export class CoreBrandingError extends Error {
  readonly type: CoreBrandingErrorType;
  readonly status: number | null;

  constructor(type: CoreBrandingErrorType, status: number | null = null) {
    super(type);
    this.name = "CoreBrandingError";
    this.type = type;
    this.status = status;
  }
}

export type CompanyLogo = Readonly<{ bytes: Uint8Array<ArrayBuffer>; contentType: string }>;

function companyEndpoint(empresaId: string, resource: "personalizacion" | "logo"): string {
  const configuration = getServerCoreApiBaseUrl();
  if (!configuration.ok) throw new CoreBrandingError("configuration");
  return `${configuration.baseUrl}/api/impulsate-movil/empresas/${encodeURIComponent(empresaId)}/${resource}`;
}

async function requestCore(url: string, accessToken: string, signal: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
  } catch {
    throw new CoreBrandingError("network");
  }
  // El estado se revisa antes de leer el cuerpo: un 401 sin cuerpo debe renovar la sesión.
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new CoreBrandingError("http", response.status);
  }
  return response;
}

export async function getCompanyBrandingFromCore(
  accessToken: string,
  empresaId: string,
  signal: AbortSignal,
): Promise<CompanyBranding> {
  const response = await requestCore(companyEndpoint(empresaId, "personalizacion"), accessToken, signal);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new CoreBrandingError("protocol");
  }
  return parseCompanyBranding(body, empresaId);
}

/** Lee el cuerpo con tope de tamaño sin confiar en Content-Length. */
async function readLimited(response: Response, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > limit) {
    await response.body?.cancel().catch(() => undefined);
    throw new CoreBrandingError("too_large");
  }
  if (!response.body) throw new CoreBrandingError("protocol");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      throw new CoreBrandingError("too_large");
    }
    chunks.push(value);
  }
  if (total === 0) throw new CoreBrandingError("protocol");

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function getCompanyLogoFromCore(
  accessToken: string,
  empresaId: string,
  signal: AbortSignal,
): Promise<CompanyLogo> {
  const response = await requestCore(companyEndpoint(empresaId, "logo"), accessToken, signal);
  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!COMPANY_LOGO_CONTENT_TYPES.has(contentType)) {
    await response.body?.cancel().catch(() => undefined);
    throw new CoreBrandingError("protocol");
  }
  const bytes = await readLimited(response, COMPANY_LOGO_MAX_BYTES);
  if (!matchesImageSignature(bytes, contentType)) throw new CoreBrandingError("protocol");
  return { bytes, contentType };
}
