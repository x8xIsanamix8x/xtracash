import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  formatAmountInput,
  formatAmountOnBlur,
  formatBank,
  formatBsAmount,
  formatDocument,
  formatPercentage,
  formatPhone,
  formatRateLabel,
  normalizeVenezuelanPhone,
} from "../../src/features/mobile-payment/format.ts";
import { parsePastedPaymentData } from "../../src/features/mobile-payment/parsePastedPaymentData.ts";
import {
  getMobilePaymentNavigationDecision,
  hasMobilePaymentProgress,
} from "../../src/features/mobile-payment/navigation.ts";

const projectUrl = new URL("../../", import.meta.url);

test("conserva el código y el nombre bancario completo", () => {
  assert.equal(
    formatBank({
      code: "0177",
      name: "Banco de la Fuerza Armada Nacional Bolivariana",
    }),
    "0177 · Banco de la Fuerza Armada Nacional Bolivariana",
  );
});

test("presenta importes, teléfono y documento sin alterar sus valores canónicos", () => {
  assert.equal(formatBsAmount("222.00"), "Bs. 222,00");
  assert.equal(formatPhone("04241678905"), "0424-1678905");
  assert.equal(formatDocument("V", "78974565"), "V-78.974.565");
});

test("mapea únicamente fuentes de tasa conocidas y no muestra enums técnicos", () => {
  assert.equal(
    formatRateLabel("36.50", "BANCO_ACTIVO"),
    "Bs. 36,50 · Banco Activo",
  );
  assert.equal(formatRateLabel("36.50", "FUENTE_NUEVA"), "Bs. 36,50");
  assert.equal(formatRateLabel("37.00", "BCV"), "Bs. 37,00 · BCV");
  assert.equal(
    formatRateLabel("853.49930000", "BANCO_ACTIVO"),
    "Bs. 853,50 · Banco Activo",
  );
  assert.equal(formatPercentage("0.0333"), "0,03%");
  assert.equal(formatPercentage("0.1000"), "0,10%");
});

test("protege la salida del pago cuando ya existen datos", () => {
  const hasEnteredData = hasMobilePaymentProgress({
    amount: "1.500,00",
    recipientMode: "manual",
    selectedContactId: null,
    step: "details",
  });

  assert.equal(hasEnteredData, true);
  assert.equal(getMobilePaymentNavigationDecision({
    destination: "movements",
    hasEnteredData,
    isTransactionPending: false,
    step: "details",
  }), "confirm");

  assert.equal(hasMobilePaymentProgress({
    amount: "",
    concept: "Medicinas",
    recipientMode: "choice",
    selectedContactId: null,
    selectedIcon: null,
    step: "details",
  }), true);

  assert.equal(hasMobilePaymentProgress({
    amount: "",
    concept: "",
    recipientMode: "choice",
    selectedContactId: null,
    selectedIcon: "stethoscope",
    step: "details",
  }), true);
});

test("bloquea la navegación transaccional y libera las pantallas de resultado", () => {
  assert.equal(getMobilePaymentNavigationDecision({
    destination: "profile",
    hasEnteredData: true,
    isTransactionPending: true,
    step: "review",
  }), "stay");
  assert.equal(getMobilePaymentNavigationDecision({
    destination: "home",
    hasEnteredData: true,
    isTransactionPending: false,
    step: "result",
  }), "allow");
  assert.equal(getMobilePaymentNavigationDecision({
    destination: "mobile-payment",
    hasEnteredData: false,
    isTransactionPending: false,
    step: "details",
  }), "stay");
});

test("mantiene estable el viewport de iOS y hace visible el procesamiento del pago", async () => {
  const [globalStyles, mobilePayment, reviewStep] = await Promise.all([
    readFile(new URL("src/app/globals.css", projectUrl), "utf8"),
    readFile(
      new URL("src/features/mobile-payment/MobilePaymentView.tsx", projectUrl),
      "utf8",
    ),
    readFile(
      new URL("src/features/mobile-payment/components/ReviewStep.tsx", projectUrl),
      "utf8",
    ),
  ]);

  assert.match(globalStyles, /@supports \(-webkit-touch-callout: none\)/);
  assert.match(globalStyles, /input,\s*textarea,\s*select \{\s*font-size: 1rem !important;/);
  assert.match(mobilePayment, /paymentContentRef\.current\?\.scrollIntoView/);

  const stickyActions = reviewStep.slice(reviewStep.indexOf('position: { xs: "sticky"'));
  assert.match(stickyActions, /role="status"/);
  assert.match(stickyActions, /Confirmando transferencia…/);
});

test("mantiene legibles los labels de los campos de Pago Móvil", async () => {
  const fieldStyles = await readFile(
    new URL(
      "src/features/mobile-payment/components/paymentFieldStyle.ts",
      projectUrl,
    ),
    "utf8",
  );

  assert.match(
    fieldStyles,
    /"& \.MuiInputLabel-root": \{\s*color: "secondary\.main",\s*fontSize: "1\.125rem",\s*fontWeight: 600,/,
  );
});

test("TCP: el beneficiario recibe el monto completo; los comprobantes anteriores siguen sin la comisión", async () => {
  const { sentMinorUnits, tcpReceivedLabel } = await import("../../src/features/mobile-payment/format.ts");
  assert.equal(tcpReceivedLabel({ amountBs: "93548.19", financing: { level: 0 } }), "Bs. 93.548,19");
  assert.equal(tcpReceivedLabel({ amountBs: "93548.19", financing: { level: 3 } }), null);
  assert.equal(sentMinorUnits({ amountMinorUnits: 9354819, feeMinorUnits: 280645, totalMinorUnits: 9354819 }), 9074174);
  assert.equal(sentMinorUnits({ amountMinorUnits: 500000, feeMinorUnits: 15000, totalMinorUnits: 515000 }), 500000);
});

test("formatea miles en vivo sin convertir el punto de miles en coma al borrar desde 150.000", () => {
  // Escribiendo 150000 dígito a dígito
  let value = formatAmountInput("1", "");
  assert.equal(value, "1");
  value = formatAmountInput("15", value);
  assert.equal(value, "15");
  value = formatAmountInput("150", value);
  assert.equal(value, "150");
  value = formatAmountInput("1500", value);
  assert.equal(value, "1.500");
  value = formatAmountInput("1.5000", value);
  assert.equal(value, "15.000");
  value = formatAmountInput("15.0000", value);
  assert.equal(value, "150.000");

  // Borrando un cero desde 150.000 -> NO debe convertirse en 150,00
  value = formatAmountInput("150.00", "150.000");
  assert.equal(value, "15.000");

  // Volviendo a escribir el 0 -> debe regresar a 150.000
  value = formatAmountInput("15.0000", value);
  assert.equal(value, "150.000");

  // Borrando directamente el punto separador de miles tampoco traba el borrado
  assert.equal(formatAmountInput("150000", "150.000"), "15.000");

  // Si el usuario pulsa explícitamente "." o "," para decimales, sí abre decimales
  assert.equal(formatAmountInput("150.000.", "150.000"), "150.000,");
  assert.equal(formatAmountInput("150.000,50", "150.000,"), "150.000,50");
  assert.equal(formatAmountInput("150.", "150"), "150,");
});

test("normaliza teléfonos venezolanos de 10 dígitos, +58, +580 y 0058 al formato 04xx", () => {
  assert.equal(normalizeVenezuelanPhone("4242279042"), "04242279042");
  assert.equal(normalizeVenezuelanPhone("424-227-9042"), "04242279042");
  assert.equal(normalizeVenezuelanPhone("04242279042"), "04242279042");
  assert.equal(normalizeVenezuelanPhone("+58 424-2279042"), "04242279042");
  assert.equal(normalizeVenezuelanPhone("+58 0424-2279042"), "04242279042");
  assert.equal(normalizeVenezuelanPhone("00584242279042"), "04242279042");
  assert.equal(normalizeVenezuelanPhone("005804242279042"), "04242279042");
  assert.equal(formatPhone("4242279042"), "0424-2279042");
});

test("formatAmountInput y formatAmountOnBlur manejan pegado de decimales cortos, formato US y coma final", () => {
  assert.equal(formatAmountInput("50.25", "1.000,00"), "50,25");
  assert.equal(formatAmountInput("1,250.50", ""), "1.250,50");
  assert.equal(formatAmountOnBlur("100,"), "100,00");
});

test("parsePastedPaymentData extrae teléfonos de 10 dígitos, paréntesis y montos con Bs al final sin confundir cuentas de 20 dígitos", () => {
  const banks = [{ code: "0105", name: "Mercantil Banco" }];
  const parsed = parsePastedPaymentData(
    "Mercantil V-26.473.515 4242279042 1.500,00 Bs",
    banks,
  );
  assert.equal(parsed.phone, "04242279042");
  assert.equal(parsed.bankCode, "0105");
  assert.equal(parsed.documentNumber, "26473515");
  assert.equal(parsed.amount, "1.500,00");

  const withParens = parsePastedPaymentData("(0414) 123-4567", banks);
  assert.equal(withParens.phone, "04141234567");

  const accountNumberOnly = parsePastedPaymentData("01050414123456789012", banks);
  assert.equal(accountNumberOnly.phone, undefined);
});
