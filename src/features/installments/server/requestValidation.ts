import { getCaracasCalendarDate, isAllowedPaymentDate } from "../calendarDate";
import { isWalletInitialPaymentRequest } from "../../marketplace/contractValidation";
import { isRecord } from "../contractValidation";
import { bankReferencePattern, reportPhonePattern } from "../reportForm";
import type {
  CreateInstallmentReportRequest,
  CreateWalletInstallmentReportRequest,
  PaymentOptionKind,
} from "../types";
import { parsePaymentSupport } from "./paymentSupportValidation";

const amountPattern = /^(0|[1-9]\d*)\.(\d{2})$/;
/** Igual que Core: letra V, E, P, J, G o C, guion opcional y de 1 a 9 dígitos. */
const payerDocumentPattern = /^[VEPJGC]-?\d{1,9}$/;
const bsPaymentOptions = new Set<PaymentOptionKind>(["PROXIMA", "CUOTAS", "TODAS", "MONTO"]);
const walletPaymentOptions = new Set<Exclude<PaymentOptionKind, "MONTO">>([
  "PROXIMA",
  "CUOTAS",
  "TODAS",
]);

export function isPositiveAmount(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = amountPattern.exec(value);
  if (!match) return false;

  const minorUnitsText = `${match[1]}${match[2]}`;
  if (minorUnitsText.length > 15) return false;
  return BigInt(minorUnitsText) > BigInt(0);
}

/** `installmentCount` entero positivo solo con `CUOTAS`; ausente con las demás opciones. */
function isValidInstallmentCount(option: PaymentOptionKind, count: unknown) {
  return option === "CUOTAS"
    ? typeof count === "number" && Number.isInteger(count) && count >= 1
    : count === undefined;
}

export type CreateInstallmentReportValidation =
  | Readonly<{ ok: true; value: CreateInstallmentReportRequest }>
  | Readonly<{
    ok: false;
    error: "invalid_payment_support" | "invalid_request" | "payment_support_too_large";
  }>;

export function validateCreateInstallmentReportRequest(
  value: unknown,
  today = getCaracasCalendarDate(),
): CreateInstallmentReportValidation {
  if (
    !isRecord(value)
    || typeof value.option !== "string"
    || !bsPaymentOptions.has(value.option as PaymentOptionKind)
    || !isPositiveAmount(value.amountBs)
    || typeof value.senderBank !== "string"
    || !/^\d{4}$/.test(value.senderBank)
    || typeof value.senderPhone !== "string"
    || !reportPhonePattern.test(value.senderPhone)
    || typeof value.paymentDate !== "string"
    || !isAllowedPaymentDate(value.paymentDate, today)
    || typeof value.bankReference !== "string"
    || !bankReferencePattern.test(value.bankReference)
    || (value.payerDocument !== undefined && (
      typeof value.payerDocument !== "string" || !payerDocumentPattern.test(value.payerDocument)
    ))
  ) {
    return { ok: false, error: "invalid_request" };
  }

  const option = value.option as PaymentOptionKind;
  const count = value.installmentCount;
  if (!isValidInstallmentCount(option, count)) return { ok: false, error: "invalid_request" };

  let receipt: CreateInstallmentReportRequest["receipt"];
  if (value.receipt !== undefined) {
    const receiptResult = parsePaymentSupport(value.receipt);
    if (!receiptResult.ok) {
      return {
        ok: false,
        error: receiptResult.error === "too_large"
          ? "payment_support_too_large"
          : "invalid_payment_support",
      };
    }
    receipt = receiptResult.value;
  }

  return {
    ok: true,
    value: {
      option,
      ...(option === "CUOTAS" ? { installmentCount: count as number } : {}),
      amountBs: value.amountBs as string,
      senderBank: value.senderBank,
      ...(typeof value.payerDocument === "string" ? { payerDocument: value.payerDocument } : {}),
      senderPhone: value.senderPhone,
      paymentDate: value.paymentDate,
      bankReference: value.bankReference,
      ...(receipt ? { receipt } : {}),
    },
  };
}

/**
 * 1dfppz4ky1p: el reporte de cuotas pagadas con wallet. El `pago` se valida igual que el de la inicial del
 * marketplace, más la fecha de hoy o antes. Que el monto alcance lo decide Core (`MONTO_NO_COINCIDE`).
 */
export function validateWalletInstallmentReportRequest(
  value: unknown,
  today = getCaracasCalendarDate(),
): Readonly<{ ok: true; value: CreateWalletInstallmentReportRequest }> | Readonly<{ ok: false }> {
  if (
    !isRecord(value)
    || typeof value.option !== "string"
    || !walletPaymentOptions.has(value.option as Exclude<PaymentOptionKind, "MONTO">)
    || !isValidInstallmentCount(value.option as PaymentOptionKind, value.installmentCount)
    || !isWalletInitialPaymentRequest(value.pago)
    || !isAllowedPaymentDate((value.pago as Record<string, unknown>).fechaPago as string, today)
  ) {
    return { ok: false };
  }
  const option = value.option as Exclude<PaymentOptionKind, "MONTO">;
  const pago = value.pago as CreateWalletInstallmentReportRequest["pago"];
  return {
    ok: true,
    value: {
      option,
      ...(option === "CUOTAS" ? { installmentCount: value.installmentCount as number } : {}),
      pago: {
        walletOrigen: pago.walletOrigen.trim(),
        correo: pago.correo.trim(),
        hashTransaccion: pago.hashTransaccion.trim(),
        fechaPago: pago.fechaPago,
        montoUsdt: pago.montoUsdt,
        ...(pago.captura ? { captura: { nombreArchivo: pago.captura.nombreArchivo, contenidoBase64: pago.captura.contenidoBase64 } } : {}),
      },
    },
  };
}

/** `?paymentDate=` es opcional; si viene, debe ser una fecha válida no futura. */
export function parsePaymentDateQuery(
  value: string | null,
  today = getCaracasCalendarDate(),
): Readonly<{ ok: true; value: string | null }> | Readonly<{ ok: false }> {
  if (value === null || value === "") return { ok: true, value: null };
  return isAllowedPaymentDate(value, today) ? { ok: true, value } : { ok: false };
}
