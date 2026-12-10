import {
  parseConsumptionDetail,
  parseInstallmentReportResult,
  parseInstallmentsBffError,
  parseInstallmentsOverview,
  parsePaymentData,
  parseSourceBank,
} from "../contractValidation";
import type {
  ConsumptionDetail,
  CreateInstallmentReportRequest,
  CreateWalletInstallmentReportRequest,
  InstallmentReportResult,
  InstallmentsOverview,
  PaymentData,
  SourceBank,
} from "../types";

export type InstallmentsServiceErrorType =
  | "aborted"
  | "amount_mismatch"
  | "hash_used"
  | "wallet_amount_too_low"
  | "wallet_unavailable"
  | "invalid"
  | "invalid_support"
  | "network"
  | "no_debt"
  | "not_found"
  | "rate_unavailable"
  | "report_pending"
  | "server"
  | "support_too_large"
  | "unauthenticated"
  | "unconfigured";

export class InstallmentsServiceError extends Error {
  readonly type: InstallmentsServiceErrorType;
  /** Solo con `amount_mismatch`. */
  readonly expectedAmountBs: string | null;
  readonly reportedAmountBs: string | null;
  /** Solo con `wallet_amount_too_low`. */
  readonly minimumUsdt: string | null;

  constructor(
    type: InstallmentsServiceErrorType,
    amounts: Readonly<{ expectedAmountBs: string | null; reportedAmountBs: string | null; minimumUsdt?: string }> = {
      expectedAmountBs: null,
      reportedAmountBs: null,
    },
  ) {
    super(type);
    this.name = "InstallmentsServiceError";
    this.type = type;
    this.expectedAmountBs = amounts.expectedAmountBs;
    this.reportedAmountBs = amounts.reportedAmountBs;
    this.minimumUsdt = amounts.minimumUsdt ?? null;
  }
}

const errorTypes = {
  amount_mismatch: "amount_mismatch",
  hash_used: "hash_used",
  wallet_amount_too_low: "wallet_amount_too_low",
  wallet_unavailable: "wallet_unavailable",
  consumption_not_found: "not_found",
  invalid_payment_support: "invalid_support",
  invalid_request: "invalid",
  no_debt: "no_debt",
  payment_data_unconfigured: "unconfigured",
  payment_support_too_large: "support_too_large",
  rate_unavailable: "rate_unavailable",
  report_pending: "report_pending",
} as const satisfies Record<string, InstallmentsServiceErrorType>;

async function request(
  pathname: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(pathname, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      signal,
    });
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.name === "AbortError")) {
      throw new InstallmentsServiceError("aborted");
    }
    throw new InstallmentsServiceError("network");
  }

  if (response.status === 401) throw new InstallmentsServiceError("unauthenticated");

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    if (response.ok) throw new InstallmentsServiceError("invalid");
  }

  if (!response.ok) {
    const error = parseInstallmentsBffError(body);
    if (error) throw new InstallmentsServiceError(errorTypes[error.error], error);
    throw new InstallmentsServiceError(response.status >= 500 ? "server" : "invalid");
  }

  return body;
}

function parsedOrThrow<T>(value: T | null): T {
  if (value === null) throw new InstallmentsServiceError("invalid");
  return value;
}

export async function getInstallments(signal: AbortSignal, lineaId?: string | null): Promise<InstallmentsOverview> {
  return parsedOrThrow(parseInstallmentsOverview(
    await request(lineaId ? `/api/installments?lineaId=${encodeURIComponent(lineaId)}` : "/api/installments", {}, signal),
  ));
}

export async function getSourceBanks(signal: AbortSignal): Promise<readonly SourceBank[]> {
  const body = await request("/api/installments/banks", {}, signal);
  if (!Array.isArray(body) || body.length === 0) throw new InstallmentsServiceError("invalid");
  const banks = body.map(parseSourceBank);
  if (banks.some((bank) => bank === null)) throw new InstallmentsServiceError("invalid");
  return banks as SourceBank[];
}

export async function getConsumptionDetail(
  consumptionId: string,
  signal: AbortSignal,
): Promise<ConsumptionDetail> {
  return parsedOrThrow(parseConsumptionDetail(
    await request(`/api/installments/${encodeURIComponent(consumptionId)}`, {}, signal),
  ));
}

export async function getPaymentData(
  consumptionId: string,
  paymentDate: string | null,
  signal: AbortSignal,
): Promise<PaymentData> {
  const query = paymentDate ? `?${new URLSearchParams({ paymentDate })}` : "";
  return parsedOrThrow(parsePaymentData(await request(
    `/api/installments/${encodeURIComponent(consumptionId)}/payment-data${query}`,
    {},
    signal,
  )));
}

export async function createInstallmentReport(
  consumptionId: string,
  report: CreateInstallmentReportRequest,
  signal: AbortSignal,
): Promise<InstallmentReportResult> {
  return parsedOrThrow(parseInstallmentReportResult(await request(
    `/api/installments/${encodeURIComponent(consumptionId)}/reports`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
    },
    signal,
  )));
}

/** 1dfppz4ky1p: reporte de cuotas del marketplace pagadas con wallet USDT. */
export async function createWalletInstallmentReport(
  consumptionId: string,
  report: CreateWalletInstallmentReportRequest,
  signal: AbortSignal,
): Promise<InstallmentReportResult> {
  return parsedOrThrow(parseInstallmentReportResult(await request(
    `/api/installments/${encodeURIComponent(consumptionId)}/reports/wallet`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
    },
    signal,
  )));
}
