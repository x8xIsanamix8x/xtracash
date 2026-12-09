import "server-only";

import { getServerCoreApiBaseUrl } from "@/config/serverCoreApi";

import { CoreAccountSummaryError } from "./coreAccountSummary";
import { parseWalletLines, type WalletCompanyLine } from "../walletLines";

function getLinesEndpoint(): string {
  const configuration = getServerCoreApiBaseUrl();
  if (!configuration.ok) {
    throw new CoreAccountSummaryError("configuration");
  }

  return `${configuration.baseUrl}/api/impulsate-movil/lineas`;
}

export async function getWalletLinesFromCore(
  accessToken: string,
  signal: AbortSignal,
): Promise<WalletCompanyLine[]> {
  let response: Response;

  try {
    response = await fetch(getLinesEndpoint(), {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
  } catch (error) {
    if (error instanceof CoreAccountSummaryError) throw error;
    throw new CoreAccountSummaryError("network");
  }

  // Retrocompatibilidad: si core-api todavía no expone /lineas, degradamos a flujo de 1 sola línea.
  if (response.status === 404) {
    return [];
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

  const parsed = parseWalletLines(body);
  return parsed ?? [];
}
