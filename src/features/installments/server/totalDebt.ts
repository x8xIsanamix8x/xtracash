import "server-only";

import { getServerCoreApiBaseUrl } from "@/config/serverCoreApi";

import {
  parseTotalDebtOtpResult,
  parseTotalDebtPaymentResult,
  parseTotalDebtQuote,
} from "../totalDebt";
import type { TotalDebtPaymentResult, TotalDebtQuote } from "../totalDebt";
import { parseCoreProblem } from "./coreContracts";
import { CoreInstallmentsError } from "./coreInstallments";
import type { TotalDebtCoreBody } from "./totalDebtValidation";

const basePath = "/api/impulsate-movil/pago-total";

type TotalDebtRequestOptions = Readonly<{
  accessToken: string;
  signal: AbortSignal;
  body?: TotalDebtCoreBody;
  idempotencyKey?: string;
}>;

/**
 * Llama a Core y revisa el estado HTTP antes de leer el cuerpo: un 401 sin JSON
 * sigue siendo 401 (para que la ruta renueve la sesión) y no un error de protocolo.
 */
async function requestTotalDebtCore(
  path: string,
  { accessToken, signal, body, idempotencyKey }: TotalDebtRequestOptions,
): Promise<unknown> {
  const configuration = getServerCoreApiBaseUrl();
  if (!configuration.ok) throw new CoreInstallmentsError("configuration");

  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  let response: Response;
  try {
    response = await fetch(`${configuration.baseUrl}${basePath}${path}`, {
      method: body === undefined ? "GET" : "POST",
      cache: "no-store",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch {
    throw new CoreInstallmentsError("network");
  }

  if (!response.ok) {
    let problem: unknown = null;
    try {
      problem = await response.json();
    } catch {
      // Sin cuerpo JSON: el error se clasifica solo por el estado HTTP.
    }
    throw new CoreInstallmentsError("http", response.status, parseCoreProblem(problem));
  }

  try {
    return await response.json();
  } catch {
    throw new CoreInstallmentsError("protocol");
  }
}

function parsedOrThrow<T>(value: T | null): T {
  if (value === null) throw new CoreInstallmentsError("protocol");
  return value;
}

export async function getTotalDebtQuoteFromCore(
  accessToken: string,
  lineaId: string,
  paymentDate: string | null,
  signal: AbortSignal,
): Promise<TotalDebtQuote> {
  const query = new URLSearchParams({ lineaId });
  if (paymentDate) query.set("paymentDate", paymentDate);
  return parsedOrThrow(parseTotalDebtQuote(
    await requestTotalDebtCore(`?${query}`, { accessToken, signal }),
  ));
}

export async function requestTotalDebtOtpInCore(
  accessToken: string,
  body: TotalDebtCoreBody,
  signal: AbortSignal,
): Promise<Readonly<{ requested: boolean }>> {
  return parsedOrThrow(parseTotalDebtOtpResult(
    await requestTotalDebtCore("/c2p/otp", { accessToken, signal, body }),
  ));
}

export async function payTotalDebtInCore(
  accessToken: string,
  action: "c2p" | "reporte",
  body: TotalDebtCoreBody,
  idempotencyKey: string,
  signal: AbortSignal,
): Promise<TotalDebtPaymentResult> {
  return parsedOrThrow(parseTotalDebtPaymentResult(
    await requestTotalDebtCore(`/${action}`, { accessToken, signal, body, idempotencyKey }),
  ));
}
