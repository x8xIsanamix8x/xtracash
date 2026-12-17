import type { Bank, DocumentType } from "./types";

function formatParsedAmount(raw: string): string {
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return "";
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let integerPart = cleaned;
  let decimalPart = "";

  if (lastComma > lastDot) {
    integerPart = cleaned.slice(0, lastComma).replace(/\D/g, "");
    decimalPart = cleaned.slice(lastComma + 1).replace(/\D/g, "").slice(0, 2);
  } else if (lastDot > -1 && cleaned.length - lastDot - 1 <= 2) {
    integerPart = cleaned.slice(0, lastDot).replace(/\D/g, "");
    decimalPart = cleaned.slice(lastDot + 1).replace(/\D/g, "").slice(0, 2);
  } else {
    integerPart = cleaned.replace(/\D/g, "");
  }

  integerPart = integerPart.replace(/^0+(?=\d)/, "");
  if (!integerPart && !decimalPart) return "";
  const grouped = (integerPart || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decimalPart ? `${grouped},${decimalPart}` : grouped;
}

export type ParsedPaymentClipboard = Readonly<{
  bankCode?: string;
  documentType?: DocumentType;
  documentNumber?: string;
  phone?: string;
  amount?: string;
}>;

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Extrae datos de Pago Móvil desde un texto pegado o contenido QR venezolano
 * (por ejemplo: "0134 0414-011-6525 V-20.500.000", "Banesco\n04141234567\n20500000").
 */
export function parsePastedPaymentData(
  rawText: string,
  banks: readonly Bank[],
): ParsedPaymentClipboard {
  const text = rawText.trim();
  if (!text) return {};

  const result: {
    bankCode?: string;
    documentType?: DocumentType;
    documentNumber?: string;
    phone?: string;
    amount?: string;
  } = {};

  // 1. Teléfono móvil venezolano (0412/0414/0416/0422/0424/0426 + 7 dígitos, con o sin 0/+58/paréntesis/guiones)
  const phoneMatch = text.match(/(?<!\d)(?:\+?58[\s.-]?0?|\(?0)?(4(?:12|14|16|22|24|26))\)?[\s.-]?(\d{3})[\s.-]?(\d{4})(?!\d)/);
  if (phoneMatch) {
    result.phone = `0${phoneMatch[1]}${phoneMatch[2]}${phoneMatch[3]}`;
  }

  // 2. Documento con prefijo explícito (V o J) + 6 a 9 dígitos (con o sin puntos/guiones)
  const docPrefixed = text.match(/\b([VJvejgp])[\s.-]?(\d{1,3}(?:\.?\d{3}){1,2}|\d{6,9})\b/i);
  if (docPrefixed) {
    const digits = docPrefixed[2].replace(/\D/g, "");
    if (digits.length >= 6 && digits.length <= 9) {
      const prefix = docPrefixed[1].toUpperCase();
      result.documentType = prefix === "J" ? "J" : "V";
      result.documentNumber = digits;
    }
  } else {
    // Fallback: número de 7 a 9 dígitos que no sea el teléfono
    const withoutPhone = phoneMatch ? text.replace(phoneMatch[0], " ") : text;
    const bareDoc = withoutPhone.match(/\b(\d{1,3}(?:\.\d{3}){2}|\d{7,9})\b/);
    if (bareDoc) {
      const digits = bareDoc[1].replace(/\D/g, "");
      if (digits.length >= 6 && digits.length <= 9) {
        result.documentType = "V";
        result.documentNumber = digits;
      }
    }
  }

  // 3. Código de banco de 4 dígitos (01xx) que exista en el catálogo
  const bankCodes = new Set(banks.map((b) => b.code));
  const codeMatches = text.match(/\b(01\d{2})\b/g) ?? [];
  for (const code of codeMatches) {
    if (bankCodes.has(code)) {
      result.bankCode = code;
      break;
    }
  }
  // Si no vino el código numérico, buscar por nombre de banco
  if (!result.bankCode) {
    const normalized = normalizeText(text);
    const matchedBank = banks.find((bank) => {
      const bankNorm = normalizeText(bank.name);
      return bankNorm.length >= 3 && (
        normalized.includes(bankNorm)
        || bankNorm.split(/\s+/).some((word) => word.length >= 4 && word !== "banco" && word !== "nacional" && normalized.includes(word))
      );
    });
    if (matchedBank) {
      result.bankCode = matchedBank.code;
    }
  }

  // 4. Monto opcional si viene explícito con "Bs" (prefijo o sufijo)
  const amountMatch = text.match(/\b(?:bs\.?|ves)\s*(\d[\d.,]*)/i)
    ?? text.match(/(\d[\d.,]*)\s*(?:bs\.?|ves)\b/i);
  if (amountMatch) {
    const formatted = formatParsedAmount(amountMatch[1]);
    if (formatted) result.amount = formatted;
  }

  return result;
}
