import { isCalendarDate } from "../calendarDate";
import {
  isCalendarDateString,
  isNonEmptyString,
  isRecord,
  isUuid,
  normalizeAmount,
  optionalMinimum,
  parseConsumptionDetail,
  parseConsumptionStatus,
  parseInstallmentStatus,
  parseMoney,
  parsePaymentOption,
  parseSourceBank,
  parseWalletAccount,
} from "../contractValidation";
import type {
  CalendarInstallment,
  ConsumptionDetail,
  ConsumptionStatus,
  InstallmentReportResult,
  InstallmentsOverview,
  Money,
  PaymentData,
  PaymentOption,
  SourceBank,
} from "../types";

/** Un consumo de `GET /api/impulsate-movil/financiamientos`. */
export type CoreFinancing = Readonly<{
  consumptionId: string;
  label: string;
  status: ConsumptionStatus;
  consumedOn: string;
  amount: Money;
  totalInstallments: number;
  paidInstallments: number;
  /** El cronograma completo (SPEC-10). */
  installments: readonly CalendarInstallment[];
}>;

export type CoreProblem = Readonly<{
  code: string | null;
  expectedAmountBs: string | null;
  reportedAmountBs: string | null;
  /** `montoMinimoUsdt` de `MONTO_NO_COINCIDE` (pago con wallet). */
  minimumUsdt?: string;
}>;

function parseCoreFinancingInstallment(value: unknown): CalendarInstallment | null {
  if (!isRecord(value)) return null;
  const amount = parseMoney(value.total);
  const status = parseInstallmentStatus(value.estado);
  const paidOn = value.pagadaEl === null || value.pagadaEl === undefined ? null : value.pagadaEl;
  if (
    !isUuid(value.cuotaId)
    || typeof value.numero !== "number"
    || !Number.isInteger(value.numero)
    || value.numero < 1
    || typeof value.vencimiento !== "string"
    || !isCalendarDate(value.vencimiento)
    || !amount
    || status === null
    || (paidOn !== null && (typeof paidOn !== "string" || !isCalendarDate(paidOn)))
  ) {
    return null;
  }
  return {
    installmentId: value.cuotaId,
    number: value.numero,
    dueDate: value.vencimiento,
    amount,
    status,
    paidOn,
  };
}

function parseCoreFinancing(value: unknown): CoreFinancing | null {
  if (!isRecord(value) || !Array.isArray(value.cuotas)) return null;
  const amount = parseMoney(value.montoSolicitado);
  const status = parseConsumptionStatus(value.estado);
  const installments = value.cuotas.map(parseCoreFinancingInstallment);

  if (
    !isUuid(value.consumoId)
    || !isNonEmptyString(value.etiqueta)
    || !isCalendarDateString(value.fecha)
    || typeof value.numeroCuotas !== "number"
    || !Number.isInteger(value.numeroCuotas)
    || value.numeroCuotas < 1
    || !amount
    || status === null
    || installments.some((item) => item === null)
  ) {
    return null;
  }

  const schedule = (installments as CalendarInstallment[])
    .sort((left, right) => left.number - right.number);
  return {
    consumptionId: value.consumoId,
    label: value.etiqueta.trim(),
    status,
    consumedOn: value.fecha,
    amount,
    totalInstallments: value.numeroCuotas,
    paidInstallments: schedule.filter((item) => item.status === "PAGADA").length,
    installments: schedule,
  };
}

export function parseCoreFinancings(value: unknown): readonly CoreFinancing[] | null {
  if (!isRecord(value) || !Array.isArray(value.financiamientos)) return null;
  const items = value.financiamientos.map(parseCoreFinancing);
  return items.some((item) => item === null) ? null : items as CoreFinancing[];
}

/** `GET /api/installments`: todas las compras con su cronograma, en el orden de Core (SPEC-10). */
export function toInstallmentsOverview(financings: readonly CoreFinancing[]): InstallmentsOverview {
  return {
    schedules: financings.map((financing) => ({
      consumptionId: financing.consumptionId,
      label: financing.label,
      status: financing.status,
      totalInstallments: financing.totalInstallments,
      installments: financing.installments,
    })),
  };
}

/** `GET /api/impulsate-movil/consumos/{id}`: se renombra `installments` (total). */
export function parseCoreConsumptionDetail(value: unknown): ConsumptionDetail | null {
  if (!isRecord(value) || !isRecord(value.consumption)) return null;
  return parseConsumptionDetail({
    ...value,
    consumption: {
      ...value.consumption,
      totalInstallments: value.consumption.installments,
    },
  });
}

function parseNullableOption(value: unknown): { ok: boolean; value: PaymentOption | null } {
  if (value === null || value === undefined) return { ok: true, value: null };
  const option = parsePaymentOption(value);
  return { ok: option !== null, value: option };
}

function optionalText(value: unknown): string | null {
  return isNonEmptyString(value) ? value.trim() : null;
}

export function parseCoreBanks(value: unknown): readonly SourceBank[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const banks = value.map(parseSourceBank);
  return banks.some((bank) => bank === null) ? null : banks as SourceBank[];
}

/** `GET /api/impulsate-movil/datos-pago?consumptionId=...` + catálogo de bancos. */
export function parseCorePaymentData(
  value: unknown,
  sourceBanks: readonly SourceBank[],
): PaymentData | null {
  if (
    !isRecord(value)
    || !isRecord(value.consumption)
    || !isRecord(value.consumption.rate)
  ) {
    return null;
  }

  const consumption = value.consumption;
  const rate = consumption.rate as Record<string, unknown>;
  const hasDebt = consumption.code !== "SIN_DEUDA";
  const nextInstallment = parseNullableOption(consumption.nextInstallment);
  const allPending = parseNullableOption(consumption.allPending);
  const rawOptions = consumption.options ?? [];
  const options = Array.isArray(rawOptions) ? rawOptions.map(parsePaymentOption) : null;

  if (
    !isNonEmptyString(value.bank)
    || typeof value.bankCode !== "string"
    || !/^\d{4}$/.test(value.bankCode)
    || !isNonEmptyString(value.taxId)
    || !isNonEmptyString(value.phone)
    || !isCalendarDateString(consumption.paymentDate)
    || !isNonEmptyString(rate.bolivaresPerUsd)
    || !isCalendarDateString(rate.effectiveDate)
    || !nextInstallment.ok
    || !allPending.ok
    || options === null
    || options.some((option) => option === null)
    || (hasDebt && (allPending.value === null || options.length === 0))
  ) {
    return null;
  }

  // 1dfppz4ky1p: solo viene en cuotas del marketplace con wallet de cobro; si no sirve, no se ofrece la wallet.
  const pay = isRecord(consumption.pagarConWallet) ? consumption.pagarConWallet : null;
  const wallet = hasDebt && pay ? parseWalletAccount({
    address: pay.direccion,
    network: pay.red,
    provider: pay.proveedor,
    igtfPercent: pay.igtfPorcentaje,
    registeredEmail: pay.correoRegistro,
  }) : null;

  return {
    destination: {
      bank: value.bank.trim(),
      bankCode: value.bankCode,
      taxId: value.taxId.trim(),
      phone: value.phone.trim(),
      beneficiaryName: optionalText(value.beneficiaryName),
      account: optionalText(value.account),
      accountType: optionalText(value.accountType),
    },
    quote: {
      paymentDate: consumption.paymentDate,
      rate: {
        bolivaresPerUsd: rate.bolivaresPerUsd.trim(),
        effectiveDate: rate.effectiveDate,
      },
      hasDebt,
      nextInstallment: hasDebt ? nextInstallment.value : null,
      allPending: hasDebt ? allPending.value : null,
      options: hasDebt ? options as PaymentOption[] : [],
    },
    sourceBanks,
    ...(wallet ? { wallet } : {}),
  };
}

/** `201` de `POST /api/impulsate-movil/reportes-pago`. */
export function parseCoreReportCreated(
  value: unknown,
  receiptSent: boolean,
): InstallmentReportResult | null {
  if (!isRecord(value)) return null;
  const amount = parseMoney(value.amount);
  const reportedAmountBs = normalizeAmount(value.reportedAmount);
  if (
    !isNonEmptyString(value.id)
    || !amount
    || reportedAmountBs === null
    || !isCalendarDateString(value.paymentDate)
  ) {
    return null;
  }

  return {
    reportId: value.id,
    amount,
    reportedAmountBs,
    paymentDate: value.paymentDate,
    receiptAttached: receiptSent && isRecord(value.receipt),
  };
}

/** Cuerpo *problem+json* de un error de Core (`code`, `expectedAmount`...). */
export function parseCoreProblem(value: unknown): CoreProblem {
  if (!isRecord(value)) {
    return { code: null, expectedAmountBs: null, reportedAmountBs: null };
  }
  return {
    code: typeof value.code === "string" ? value.code : null,
    expectedAmountBs: isRecord(value.expectedAmount)
      ? normalizeAmount(value.expectedAmount.bs)
      : null,
    reportedAmountBs: normalizeAmount(value.reportedAmount),
    ...optionalMinimum(value.montoMinimoUsdt),
  };
}
