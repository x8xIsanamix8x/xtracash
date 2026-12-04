import { formatBolivars } from "../home/presentation";
import { isAllowedPaymentDate, isCalendarDate } from "./calendarDate";
import type { PaymentSelection } from "./paymentOptions";
import type {
  CreateInstallmentReportRequest,
  CreateWalletInstallmentReportRequest,
  PaymentReceipt,
  SourceBank,
} from "./types";

export const reportPhoneMaxLength = 13;
export const reportPhonePattern = /^(?=\d{11,13}$)(?:0|580?)4(12|14|16|22|24|26)\d{7,9}$/;
export const bankReferencePattern = /^\d{4,20}$/;
/** Lo que acepta Core en `payerDocument` (aquí siempre con guion, como lo muestra el campo). */
const payerDocumentPattern = /^[VEPJGC]-\d{1,9}$/;

export type ReportFormValues = Readonly<{
  senderBank: string;
  bankReference: string;
  paymentDate: string;
  /** Documento de quien pagó, p. ej. "V-12345678" (puede no ser el cliente). */
  payerDocument: string;
  senderPhone: string;
  /** Tal como lo escribe el usuario, p. ej. "68744,18". */
  amount: string;
  confirmed: boolean;
}>;

export type ReportFormField = keyof ReportFormValues;

export type ReportFormErrors = Partial<Readonly<Record<ReportFormField, string>>>;

/** Orden de los campos en pantalla: el foco va al primero con error. */
export const reportFormFieldOrder: readonly ReportFormField[] = [
  "senderBank",
  "bankReference",
  "paymentDate",
  "payerDocument",
  "senderPhone",
  "amount",
  "confirmed",
];

export function normalizeReferenceInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 20);
}

export function normalizePhoneInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, reportPhoneMaxLength);
}

/**
 * Documento mientras se escribe: letra en mayúscula (V si solo escribe números), guion
 * automático y hasta 9 dígitos. "v12345678" → "V-12345678", "12345678" → "V-12345678".
 * Una letra que Core no acepta se deja tal cual para que la validación la marque.
 */
export function normalizeDocumentInput(value: string): string {
  const text = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!text) return "";
  const hasLetter = /^[A-Z]/.test(text);
  const letter = hasLetter ? text[0] : "V";
  const digits = (hasLetter ? text.slice(1) : text).replace(/\D/g, "").slice(0, 9);
  return digits ? `${letter}-${digits}` : letter;
}

/** Documento del perfil ("V" y "12345678") como lo muestra el campo; nulo si no sirve. */
export function formatPayerDocument(documentType: string, documentNumber: string): string | null {
  const document = `${documentType.trim().toUpperCase()}-${documentNumber.trim()}`;
  return payerDocumentPattern.test(document) ? document : null;
}

/**
 * Lee un monto escrito a la venezolana o con punto decimal y lo devuelve canónico.
 * "68.744,18" → "68744.18", "68744,18" → "68744.18", "68744.18" → "68744.18",
 * "68.744" → "68744.00". Nulo si no es un monto válido (máximo 2 decimales).
 */
export function parseAmountInput(value: string): string | null {
  const text = value.replace(/\s/g, "").replace(/^Bs\.?/i, "");
  if (!text || !/^[\d.,]+$/.test(text)) return null;

  let integer: string;
  let fraction = "";
  if (text.includes(",")) {
    const parts = text.split(",");
    if (parts.length !== 2) return null;
    integer = parts[0].replace(/\./g, "");
    fraction = parts[1];
  } else {
    const match = /^(.*)\.(\d{1,2})$/.exec(text);
    if (match && !match[1].includes(".")) {
      integer = match[1];
      fraction = match[2];
    } else {
      integer = text.replace(/\./g, "");
    }
  }

  if (!/^\d+$/.test(integer) || !/^\d{0,2}$/.test(fraction)) return null;
  const normalizedInteger = integer.replace(/^0+(?=\d)/, "");
  if (normalizedInteger.length > 13) return null;
  return `${normalizedInteger}.${fraction.padEnd(2, "0")}`;
}

/** "68744.18" → "68744,18" para mostrarlo en el campo. */
export function formatAmountInput(amountBs: string): string {
  return amountBs.replace(".", ",");
}

function toCents(amountBs: string): bigint {
  return BigInt(amountBs.replace(".", ""));
}

export function compareAmounts(left: string, right: string): number {
  const difference = toCents(left) - toCents(right);
  return difference === BigInt(0) ? 0 : difference > BigInt(0) ? 1 : -1;
}

export type ReportFormContext = Readonly<{
  sourceBanks: readonly SourceBank[];
  today: string;
  /** Día del consumo: no se puede haber pagado antes. */
  minDate: string;
  /** Lo que cuesta la opción a la fecha elegida; nulo mientras se calcula. */
  expectedAmountBs: string | null;
  /** En abonos parciales (`MONTO`), el usuario confirma el monto que transfirió. */
  isPartialAmount?: boolean;
}>;

export function validatePaymentDate(value: string, context: Pick<ReportFormContext, "today" | "minDate">) {
  if (!isCalendarDate(value)) return "Selecciona la fecha en que hiciste el pago.";
  if (!isAllowedPaymentDate(value, context.today)) return "La fecha del pago no puede ser futura.";
  if (value < context.minDate) return "La fecha no puede ser anterior al consumo.";
  return null;
}

export function validateReportForm(
  values: ReportFormValues,
  context: ReportFormContext,
): ReportFormErrors {
  const errors: Partial<Record<ReportFormField, string>> = {};

  if (!context.sourceBanks.some((bank) => bank.code === values.senderBank)) {
    errors.senderBank = "Selecciona el banco desde el que pagaste.";
  }
  if (!bankReferencePattern.test(values.bankReference)) {
    errors.bankReference = "Ingresa los últimos 6 dígitos del número de referencia (solo números).";
  }
  const dateError = validatePaymentDate(values.paymentDate, context);
  if (dateError) errors.paymentDate = dateError;
  if (!values.payerDocument) {
    errors.payerDocument = "Ingresa el documento de identidad de quien hizo el pago.";
  } else if (!payerDocumentPattern.test(values.payerDocument)) {
    errors.payerDocument = "Ingresa un documento válido (p. ej. V-12345678).";
  }
  if (!reportPhonePattern.test(values.senderPhone)) {
    errors.senderPhone = "Ingresa un número móvil válido de 11 a 13 dígitos que comience por 0 o 58 (p. ej. 04141234567 o 584141234567).";
  }

  const amount = parseAmountInput(values.amount);
  if (amount === null || compareAmounts(amount, "0.00") <= 0) {
    errors.amount = "Ingresa el monto que transferiste.";
  } else if (context.expectedAmountBs && compareAmounts(amount, context.expectedAmountBs) < 0) {
    errors.amount = `El monto no puede ser menor a ${formatBolivars(context.expectedAmountBs)}.`;
  }

  if (!values.confirmed) {
    errors.confirmed = context.isPartialAmount
      ? "Confirma el monto que transferiste."
      : "Confirma que el monto corresponde a la opción seleccionada.";
  }

  return errors;
}

export function firstErrorField(errors: ReportFormErrors): ReportFormField | null {
  return reportFormFieldOrder.find((field) => errors[field]) ?? null;
}

export function toCreateReportRequest(
  values: ReportFormValues,
  selection: PaymentSelection,
  receipt?: PaymentReceipt,
): CreateInstallmentReportRequest {
  const amountBs = parseAmountInput(values.amount);
  if (amountBs === null) throw new Error("invalid_amount");

  return {
    option: selection.option,
    ...(selection.option === "CUOTAS" ? { installmentCount: selection.installmentCount } : {}),
    amountBs,
    senderBank: values.senderBank,
    payerDocument: values.payerDocument,
    senderPhone: values.senderPhone,
    paymentDate: values.paymentDate,
    bankReference: values.bankReference,
    ...(receipt ? { receipt } : {}),
  };
}

/** 1dfppz4ky1p: el cuerpo del reporte con wallet, con la opción elegida y el `pago` del formulario. */
export function toWalletReportRequest(
  selection: PaymentSelection,
  pago: CreateWalletInstallmentReportRequest["pago"],
): CreateWalletInstallmentReportRequest {
  if (selection.option === "MONTO") throw new Error("wallet_partial_not_supported");

  return {
    option: selection.option,
    ...(selection.option === "CUOTAS" ? { installmentCount: selection.installmentCount } : {}),
    pago,
  };
}
