import type { PaymentDestination, SourceBank } from "../installments/types";

export type MarketplacePaymentMethod = "mobile" | "transfer" | "c2p" | "wallet";

/**
 * 86e3pyza5: pagar la inicial con wallet digital USDT. La wallet de cobro de la empresa y el monto con el IGTF
 * (1 USDT = 1 USD); `correoRegistro` precarga el correo del formulario.
 */
export type WalletOffer = Readonly<{
  address: string;
  network: string;
  provider: string;
  amountUsd: string;
  igtfPercent: string;
  igtfUsd: string;
  totalUsdt: string;
  registeredEmail: string;
}>;

const DECIMAL = /^\d+(?:\.\d{1,2})?$/;

/** `pagarConWallet` de la compra, validado; null si la empresa no recibe pagos con wallet. */
export function parseWalletOffer(value: unknown): WalletOffer | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const address = text(raw.direccion);
  const network = text(raw.red);
  const total = text(raw.totalUsdt);
  if (!address || !network || !total || !DECIMAL.test(total)) return null;
  return {
    address,
    network,
    provider: text(raw.proveedor) ?? "CRIXTO",
    amountUsd: text(raw.montoUsd) ?? "",
    igtfPercent: text(raw.igtfPorcentaje) ?? "",
    igtfUsd: text(raw.igtfUsd) ?? "",
    totalUsdt: total,
    registeredEmail: text(raw.correoRegistro) ?? "",
  };
}

export const WALLET_RECEIPT_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;
export const WALLET_RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

/** "USDT 1.234,50"; "—" si no es un número. */
export function formatUsdt(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? `USDT ${new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}` : "—";
}

/**
 * Lo que el cliente informa de su pago con wallet, campo por campo; vacío si está bien. Con `minimumUsdt` (cuotas
 * del marketplace, 1dfppz4ky1p) el monto puede ser mayor, pero no menor.
 */
export function walletReportErrors(value: Readonly<{ wallet: string; email: string; hash: string; date: string; amountUsdt: string }>, today: string, minimumUsdt?: string) {
  const amountValid = DECIMAL.test(value.amountUsdt) && Number(value.amountUsdt) > 0;
  return {
    wallet: !value.wallet.trim() ? "Ingresa la wallet desde la que pagaste." : /\s/.test(value.wallet.trim()) ? "La wallet no lleva espacios." : "",
    email: !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.email.trim()) ? "Ingresa un correo válido." : "",
    hash: !value.hash.trim() ? "Ingresa el hash de la transacción." : /\s/.test(value.hash.trim()) ? "El hash no lleva espacios." : "",
    date: !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ? "Ingresa la fecha de la operación." : value.date > today ? "La fecha no puede ser futura." : "",
    amountUsdt: !amountValid ? "Ingresa el monto que enviaste."
      : minimumUsdt && Number(value.amountUsdt) < Number(minimumUsdt) ? `El mínimo es ${formatUsdt(minimumUsdt)} con el IGTF.` : "",
  };
}

/** La captura: JPG, PNG o PDF de hasta 5 MB; vacío si sirve. */
export function walletReceiptError(file: Readonly<{ type: string; size: number }>): string {
  if (!(WALLET_RECEIPT_TYPES as readonly string[]).includes(file.type)) return "La captura tiene que ser JPG, PNG o PDF.";
  if (file.size > WALLET_RECEIPT_MAX_BYTES) return "La captura pasa de 5 MB.";
  return "";
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Validates the open Swagger response before rendering destination instructions. */
export function parsePurchaseDestination(value: unknown): PaymentDestination | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  // CompraMarketplace documenta `pagarA` en español. Algunas respuestas Core
  // reutilizan el DTO PaymentDataResponse, cuyos campos equivalentes están en inglés.
  const bank = text(raw.banco) ?? text(raw.bank);
  const bankCode = text(raw.codigoBanco) ?? text(raw.codigo) ?? text(raw.bankCode) ?? bank;
  if (!bank || !bankCode) return null;

  return {
    bank,
    bankCode,
    taxId: text(raw.documento) ?? text(raw.taxId) ?? "",
    phone: text(raw.telefono) ?? text(raw.phone) ?? "",
    beneficiaryName: text(raw.nombre) ?? text(raw.beneficiaryName),
    account: text(raw.cuenta) ?? text(raw.account),
    accountType: text(raw.tipoCuenta) ?? text(raw.accountType),
  };
}

export function hasInitialPaymentDestination(
  destination: PaymentDestination | null,
  method: Exclude<MarketplacePaymentMethod, "c2p">,
): boolean {
  if (!destination?.bank || !destination.bankCode || !destination.taxId) return false;
  return method === "mobile" ? Boolean(destination.phone) : Boolean(destination.account);
}

/**
 * Los tres medios en bolívares forman parte del flujo; que falten instrucciones no debe ocultar el método. La wallet
 * USDT se ofrece solo si la empresa tiene wallet de cobro.
 */
export function getMarketplacePaymentMethods(walletAvailable = false): readonly MarketplacePaymentMethod[] {
  return walletAvailable ? ["mobile", "transfer", "c2p", "wallet"] : ["mobile", "transfer", "c2p"];
}

/** Tipos de documento del pagador que el cliente elige de una lista (SPEC-05). */
export const PAYER_DOCUMENT_TYPES = ["V", "E", "J", "P", "G"] as const;
export type PayerDocumentType = (typeof PAYER_DOCUMENT_TYPES)[number];

/** Solo dígitos, como máximo 9: lo que el cliente escribe en el número del documento. */
export function cleanPayerDocumentNumber(value: string): string {
  return value.replace(/\D/g, "").slice(0, 9);
}

/** Documento que viaja al BFF (`V12345678`); vacío si no se escribió número, porque es opcional. */
export function payerDocumentId(type: PayerDocumentType, number: string): string {
  const digits = cleanPayerDocumentNumber(number);
  return digits ? `${type}${digits}` : "";
}

export function isValidC2pOtp(value: string): boolean {
  return /^\d{4,8}$/.test(value);
}

export function parseC2pOtpResponse(value: unknown): { otp: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (raw.solicitada !== true || (raw.otp !== undefined && typeof raw.otp !== "string")) return null;
  const otp = typeof raw.otp === "string" ? raw.otp : "";
  return otp === "" || isValidC2pOtp(otp) ? { otp } : null;
}

export function isValidInitialPayment(value: Readonly<{
  method: MarketplacePaymentMethod;
  bank: string;
  phone: string;
  documentId: string;
  reference: string;
  date: string;
  amountBs: string;
  destination: PaymentDestination | null;
  sourceBanks: readonly SourceBank[];
  paymentEnabled: boolean;
}>): boolean {
  const bankValid = value.sourceBanks.some((bank) => bank.code === value.bank);
  const phoneValid = /^04(12|14|16|22|24|26)\d{7}$/.test(value.phone.replace(/\D/g, ""));
  const documentValid = !value.documentId || /^[VEPJGCvepjgc]-?[0-9]{1,9}$/.test(value.documentId.trim());
  const referenceValid = /^\d{4,20}$/.test(value.reference.trim());
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.date);
  const date = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))) : null;
  const calendarDateValid = Boolean(date && date.getUTCFullYear() === Number(dateParts?.[1])
    && date.getUTCMonth() + 1 === Number(dateParts?.[2]) && date.getUTCDate() === Number(dateParts?.[3]));
  const dateValid = calendarDateValid && value.date <= today;
  const amountValid = /^\d+(?:\.\d{1,2})?$/.test(value.amountBs) && Number(value.amountBs) > 0;
  const methodValid = value.method === "mobile" ? Boolean(value.destination?.bank && value.destination.taxId && value.destination.phone)
    : value.method === "transfer" ? Boolean(value.destination?.bank && value.destination.account)
      : false;
  return value.paymentEnabled && bankValid && phoneValid && documentValid && referenceValid
    && dateValid && amountValid && methodValid;
}
