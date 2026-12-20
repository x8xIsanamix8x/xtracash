import { getCaracasCalendarDate, isAllowedPaymentDate } from "../calendarDate";
import { isRecord, isUuid } from "../contractValidation";
import { bankReferencePattern, reportPhonePattern } from "../reportForm";
import { isPositiveAmount } from "./requestValidation";

export type TotalDebtAction = "otp" | "c2p" | "reporte";

/** Solo estos campos llegan a Core; cualquier otro que mande el navegador se descarta. */
export type TotalDebtCoreBody = Readonly<{
  lineaId: string;
  amount: string;
  senderBank?: string;
  bankCode?: string;
  senderPhone: string;
  payerDocument?: string;
  otp?: string;
  paymentDate?: string;
  bankReference?: string;
}>;

export type TotalDebtValidation =
  | Readonly<{ ok: true; value: TotalDebtCoreBody }>
  | Readonly<{ ok: false; error: "invalid_request" }>;

const totalDebtActions = new Set<TotalDebtAction>(["otp", "c2p", "reporte"]);
const bankCodePattern = /^\d{4}$/;
/** Igual que Core: letra V, E, P, J, G o C, guion opcional y de 1 a 9 dígitos. */
const payerDocumentPattern = /^[VEPJGC]-?\d{1,9}$/;
const otpPattern = /^\d{4,10}$/;

export function isTotalDebtAction(value: string): value is TotalDebtAction {
  return totalDebtActions.has(value as TotalDebtAction);
}

/**
 * Valida el cuerpo según el contrato de cada paso:
 * - `otp` y `c2p` usan `senderBank`; `c2p` además exige `otp`.
 * - `reporte` usa `bankCode`, `paymentDate` (hoy o antes, hora de Caracas) y `bankReference`.
 */
export function validateTotalDebtRequest(
  action: TotalDebtAction,
  value: unknown,
  today = getCaracasCalendarDate(),
): TotalDebtValidation {
  const invalid = { ok: false, error: "invalid_request" } as const;
  if (!isRecord(value)) return invalid;

  const { lineaId, amount, senderPhone, payerDocument } = value;
  if (
    !isUuid(lineaId)
    || !isPositiveAmount(amount)
    || typeof senderPhone !== "string"
    || !reportPhonePattern.test(senderPhone)
    || (payerDocument !== undefined && (
      typeof payerDocument !== "string" || !payerDocumentPattern.test(payerDocument)
    ))
  ) {
    return invalid;
  }

  const common = {
    lineaId,
    amount,
    senderPhone,
    ...(payerDocument === undefined ? {} : { payerDocument }),
  };

  if (action === "reporte") {
    const { bankCode, paymentDate, bankReference } = value;
    if (
      typeof bankCode !== "string" || !bankCodePattern.test(bankCode)
      || typeof paymentDate !== "string" || !isAllowedPaymentDate(paymentDate, today)
      || typeof bankReference !== "string" || !bankReferencePattern.test(bankReference)
    ) {
      return invalid;
    }
    return { ok: true, value: { ...common, bankCode, paymentDate, bankReference } };
  }

  const { senderBank, otp } = value;
  if (typeof senderBank !== "string" || !bankCodePattern.test(senderBank)) return invalid;
  if (action === "otp") return { ok: true, value: { ...common, senderBank } };

  if (typeof otp !== "string" || !otpPattern.test(otp)) return invalid;
  return { ok: true, value: { ...common, senderBank, otp } };
}
