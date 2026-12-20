import { isNonEmptyString, isRecord, isUuid, normalizeAmount, parseMoney } from "./contractValidation";
import type { Money } from "./types";

/** Contrato de `GET /api/impulsate-movil/pago-total?lineaId=` (deuda de una sola empresa). */
export type TotalDebtQuote = Readonly<{
  tieneDeuda: boolean;
  total: Money;
  cantidadConsumos: number;
  tieneReportePendiente: boolean;
  consumos: readonly Readonly<{ consumptionId: string; label: string; total: Money }>[];
  datosBancarios: Readonly<{
    bancoCodigo: string | null;
    telefono: string | null;
    documento: string | null;
    titular: string | null;
  }> | null;
}>;

export type TotalDebtPaymentStatus = "APROBADO" | "RECHAZADO" | "PENDIENTE";

/** Respuesta de `POST /pago-total/c2p` y `/pago-total/reporte`. */
export type TotalDebtPaymentResult = Readonly<{
  reportCode: string | null;
  /** Estados no previstos por el contrato se tratan como pendientes de revisión. */
  status: TotalDebtPaymentStatus;
  deudaRestante: Money | null;
  idempotente: boolean;
}>;

function optionalString(value: unknown) {
  return isNonEmptyString(value) ? value : null;
}

export function parseTotalDebtQuote(value: unknown): TotalDebtQuote | null {
  if (!isRecord(value) || typeof value.tieneDeuda !== "boolean") return null;
  const total = parseMoney(value.total);
  if (!total || typeof value.tieneReportePendiente !== "boolean" || !Array.isArray(value.consumos)) return null;

  const consumos = value.consumos.map((item) => {
    if (!isRecord(item) || !isUuid(item.consumptionId)) return null;
    const itemTotal = parseMoney(item.total);
    if (!itemTotal) return null;
    return {
      consumptionId: item.consumptionId,
      label: isNonEmptyString(item.label) ? item.label : "Consumo",
      total: itemTotal,
    };
  });
  if (consumos.some((item) => item === null)) return null;

  const cantidadConsumos = typeof value.cantidadConsumos === "number" && Number.isInteger(value.cantidadConsumos)
    ? value.cantidadConsumos
    : consumos.length;

  const bank = isRecord(value.datosBancarios) ? value.datosBancarios : null;
  return {
    tieneDeuda: value.tieneDeuda,
    total,
    cantidadConsumos,
    tieneReportePendiente: value.tieneReportePendiente,
    consumos: consumos as TotalDebtQuote["consumos"][number][],
    datosBancarios: bank && {
      bancoCodigo: optionalString(bank.bancoCodigo),
      telefono: optionalString(bank.telefono),
      documento: optionalString(bank.documento),
      titular: optionalString(bank.titular),
    },
  };
}

/** `{ requested: true }`: Core confirmó que el banco envió el OTP. El `otp` de la respuesta nunca se reenvía. */
export function parseTotalDebtOtpResult(value: unknown): Readonly<{ requested: boolean }> | null {
  if (!isRecord(value) || typeof value.requested !== "boolean") return null;
  return { requested: value.requested };
}

export function parseTotalDebtPaymentResult(value: unknown): TotalDebtPaymentResult | null {
  if (!isRecord(value) || !isRecord(value.reporte) || !isNonEmptyString(value.reporte.status)) return null;
  const rawStatus = value.reporte.status.toUpperCase();
  const status: TotalDebtPaymentStatus = rawStatus === "APROBADO" || rawStatus === "RECHAZADO" ? rawStatus : "PENDIENTE";
  return {
    reportCode: optionalString(value.reporte.reportCode),
    status,
    deudaRestante: parseMoney(value.deudaRestante),
    idempotente: value.idempotente === true,
  };
}

/** `true` solo si Core informó explícitamente que no queda deuda. */
export function isDebtCleared(result: TotalDebtPaymentResult) {
  return result.deudaRestante !== null && normalizeAmount(result.deudaRestante.bs) === "0.00";
}
