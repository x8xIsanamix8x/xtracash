import type { Bank, DocumentType } from "./types";

export function getBank(
  banks: readonly Bank[],
  bankCode: string,
) {
  return banks.find((bank) => bank.code === bankCode);
}

export function formatBank(bank: Bank) {
  return `${bank.code} · ${bank.name}`;
}

export function formatMinorUnits(minorUnits: number) {
  const wholeUnits = Math.floor(minorUnits / 100);
  const decimals = String(minorUnits % 100).padStart(2, "0");
  const groupedWholeUnits = groupWholeUnits(String(wholeUnits));

  return `Bs. ${groupedWholeUnits},${decimals}`;
}

export function formatBsAmount(amount: string) {
  const minorUnits = parseAmountToMinorUnits(amount);
  return minorUnits === null ? "Bs. 0,00" : formatMinorUnits(minorUnits);
}

const rateSourceLabels: Readonly<Record<string, string>> = {
  BANCO_ACTIVO: "Banco Activo",
  BCV: "BCV",
};

export function formatPercentage(value: string) {
  return `${formatDecimal(value)}%`;
}

export function formatRateLabel(rateValue: string, rateSource: string) {
  const value = `Bs. ${formatDecimal(rateValue)}`;
  const source = rateSourceLabels[rateSource.trim().toUpperCase()];

  return source ? `${value} · ${source}` : value;
}

function formatDecimal(value: string) {
  const numericValue = Number(value);

  return Number.isFinite(numericValue)
    ? numericValue.toLocaleString("es-VE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    : value.replace(".", ",");
}

function groupWholeUnits(wholeUnits: string) {
  return wholeUnits.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ".",
  );
}

function getDecimalSeparatorIndex(value: string) {
  const lastCommaIndex = value.lastIndexOf(",");
  const lastDotIndex = value.lastIndexOf(".");

  if (lastCommaIndex !== -1 && lastDotIndex !== -1) {
    // Si hay tanto coma como punto (ej. "1,250.50" formato US o "1.250,50" formato VE),
    // el último separador seguido de 1 o 2 dígitos es el separador decimal.
    if (lastDotIndex > lastCommaIndex) {
      const digitsAfterDot = value.slice(lastDotIndex + 1).replace(/\D/g, "").length;
      if (digitsAfterDot <= 2) return lastDotIndex;
    }
    return lastCommaIndex;
  }

  if (lastCommaIndex !== -1) {
    return lastCommaIndex;
  }

  if (lastDotIndex === -1) {
    return -1;
  }

  const digitsAfterLastDot = value
    .slice(lastDotIndex + 1)
    .replace(/\D/g, "").length;
  const isGroupedInteger = /^\d{1,3}(?:\.\d{3})+$/.test(value);

  if (isGroupedInteger) {
    return -1;
  }

  return digitsAfterLastDot <= 2 ? lastDotIndex : -1;
}

function isSingleCharEdit(prev: string, next: string): boolean {
  const lenDiff = Math.abs(prev.length - next.length);
  if (lenDiff > 1) return false;
  let i = 0;
  while (i < prev.length && i < next.length && prev[i] === next[i]) {
    i += 1;
  }
  let prevEnd = prev.length - 1;
  let nextEnd = next.length - 1;
  while (prevEnd >= i && nextEnd >= i && prev[prevEnd] === next[nextEnd]) {
    prevEnd -= 1;
    nextEnd -= 1;
  }
  return prevEnd - i < 1 && nextEnd - i < 1;
}

function countOccurrences(value: string, char: string) {
  let count = 0;
  for (const current of value) {
    if (current === char) count += 1;
  }
  return count;
}

function findInsertedDotIndex(rawValue: string, previousValue: string): number {
  let prefix = 0;
  while (
    prefix < previousValue.length
    && prefix < rawValue.length
    && previousValue[prefix] === rawValue[prefix]
  ) {
    prefix += 1;
  }
  if (rawValue[prefix] === ".") {
    return prefix;
  }
  return rawValue.lastIndexOf(".");
}

export function formatAmountInput(rawValue: string, previousValue?: string) {
  let workingValue = rawValue;

  if (previousValue !== undefined && !workingValue.includes(",")) {
    const prevDots = countOccurrences(previousValue, ".");
    const nextDots = countOccurrences(workingValue, ".");
    const isPaste = !isSingleCharEdit(previousValue, workingValue);

    if (nextDots > prevDots && !isPaste) {
      // El usuario acaba de pulsar "." en el teclado numérico como separador decimal.
      const insertedDotIndex = findInsertedDotIndex(workingValue, previousValue);
      if (insertedDotIndex !== -1) {
        workingValue = `${workingValue.slice(0, insertedDotIndex)},${workingValue.slice(insertedDotIndex + 1)}`;
      }
    } else if (!isPaste) {
      // Cualquier "." restante proviene del agrupador de miles previo, nunca es decimal.
      const prevHasComma = previousValue.includes(",");
      const prevDigits = previousValue.replace(/\D/g, "");
      const nextDigits = workingValue.replace(/\D/g, "");

      if (
        !prevHasComma
        && workingValue.length < previousValue.length
        && nextDots < prevDots
        && prevDigits === nextDigits
        && nextDigits.length > 0
      ) {
        // Si el usuario borró únicamente un "." separador de miles con Backspace,
        // eliminamos el dígito anterior a ese punto para que el borrado no se trabe.
        let diffIndex = 0;
        while (
          diffIndex < workingValue.length
          && previousValue[diffIndex] === workingValue[diffIndex]
        ) {
          diffIndex += 1;
        }
        const digitDeleteIndex = Math.max(0, diffIndex - 1);
        workingValue = workingValue.slice(0, digitDeleteIndex) + workingValue.slice(digitDeleteIndex + 1);
      } else {
        workingValue = nextDigits;
      }
    }
  }

  const sanitizedValue = workingValue.replace(/[^\d.,]/g, "");

  if (!sanitizedValue) {
    return "";
  }

  const decimalSeparatorIndex = previousValue !== undefined && !sanitizedValue.includes(",")
    ? (workingValue === rawValue ? getDecimalSeparatorIndex(sanitizedValue) : -1)
    : getDecimalSeparatorIndex(sanitizedValue);
  const hasDecimalSeparator = decimalSeparatorIndex !== -1;
  const wholeValue = (
    hasDecimalSeparator
      ? sanitizedValue.slice(0, decimalSeparatorIndex)
      : sanitizedValue
  ).replace(/\D/g, "");
  const decimalValue = hasDecimalSeparator
    ? sanitizedValue
      .slice(decimalSeparatorIndex + 1)
      .replace(/\D/g, "")
      .slice(0, 2)
    : "";

  if (!wholeValue && !hasDecimalSeparator) {
    return "";
  }

  const normalizedWholeValue =
    wholeValue.replace(/^0+(?=\d)/, "") || "0";
  const groupedWholeValue = groupWholeUnits(normalizedWholeValue);

  return hasDecimalSeparator
    ? `${groupedWholeValue},${decimalValue}`
    : groupedWholeValue;
}

export function parseAmountToMinorUnits(value: string) {
  const normalizedValue = value.trim();

  if (!normalizedValue) {
    return null;
  }

  let wholeValue: string;
  let decimalValue = "";

  if (normalizedValue.includes(",")) {
    if (
      !/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(
        normalizedValue,
      )
    ) {
      return null;
    }

    const [wholePart, decimalPart] = normalizedValue.split(",");
    wholeValue = wholePart.replace(/\./g, "");
    decimalValue = decimalPart;
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(normalizedValue)) {
    wholeValue = normalizedValue.replace(/\./g, "");
  } else if (/^\d+\.\d{1,2}$/.test(normalizedValue)) {
    [wholeValue, decimalValue] = normalizedValue.split(".");
  } else if (/^\d+$/.test(normalizedValue)) {
    wholeValue = normalizedValue;
  } else {
    return null;
  }

  const wholeMinorUnits = Number(wholeValue) * 100;
  const decimalMinorUnits = Number(decimalValue.padEnd(2, "0"));
  const minorUnits = wholeMinorUnits + decimalMinorUnits;

  return Number.isSafeInteger(minorUnits) ? minorUnits : null;
}

export function formatAmountOnBlur(value: string) {
  const trimmed = value.trim();
  const normalized = trimmed.endsWith(",") ? trimmed.slice(0, -1) : trimmed;
  const minorUnits = parseAmountToMinorUnits(normalized);

  if (minorUnits === null) {
    return value;
  }

  return formatMinorUnits(minorUnits).replace(/^Bs\. /, "");
}

export function normalizeVenezuelanPhone(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0058") && (digits.length === 14 || digits.length === 15)) {
    digits = digits.slice(4);
  } else if (digits.startsWith("58") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith("4")) {
    return `0${digits}`;
  }
  return digits.slice(0, 11);
}

export function maskPhone(phone: string) {
  return `${phone.slice(0, 4)} ••• ${phone.slice(-4)}`;
}

export function formatPhone(phone: string) {
  const normalized = normalizeVenezuelanPhone(phone);
  if (normalized.length === 11) {
    return `${normalized.slice(0, 4)}-${normalized.slice(4)}`;
  }
  return `${phone.slice(0, 4)}-${phone.slice(4)}`;
}

export function maskDocument(
  documentType: DocumentType,
  documentNumber: string,
) {
  return `${documentType}-••.•••.${documentNumber.slice(-3)}`;
}

export function formatDocument(
  documentType: DocumentType,
  documentNumber: string,
) {
  return `${documentType}-${groupWholeUnits(documentNumber)}`;
}

export function formatTransactionDate(transactionDate: string) {
  const date = new Date(transactionDate);
  const dateLabel = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
  const timeParts = new Intl.DateTimeFormat("es-VE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const hour = timeParts.find((part) => part.type === "hour")?.value ?? "";
  const minute = timeParts.find((part) => part.type === "minute")?.value ?? "";
  const dayPeriod = timeParts
    .find((part) => part.type === "dayPeriod")
    ?.value.replace(/\s/g, "\u00a0") ?? "";

  return {
    date: dateLabel,
    time: `${hour}:${minute}\u00a0${dayPeriod}`,
  } as const;
}

// TCP: desde el 2026-12-04 el beneficiario recibe el monto completo y la comisión se suma a la deuda.
// El Core manda nivel 0 solo en TCP.
export function tcpReceivedLabel(payment: Readonly<{ amountBs: string; financing: Readonly<{ level: number }> }>) {
  if (payment.financing.level !== 0) return null;
  const amount = parseAmountToMinorUnits(payment.amountBs);
  return amount === null ? null : formatMinorUnits(amount);
}

// En el comprobante, si el total es el monto la comisión salió de lo enviado (TCP anterior al 2026-12-04).
export function sentMinorUnits(result: Readonly<{ amountMinorUnits: number; feeMinorUnits: number; totalMinorUnits: number }>) {
  return result.feeMinorUnits > 0 && result.totalMinorUnits === result.amountMinorUnits
    ? result.amountMinorUnits - result.feeMinorUnits
    : result.amountMinorUnits;
}
