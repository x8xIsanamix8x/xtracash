import assert from "node:assert/strict";
import test from "node:test";

import { parsePastedPaymentData } from "../../src/features/mobile-payment/parsePastedPaymentData.ts";

const sampleBanks = [
  { code: "0102", name: "Banco de Venezuela" },
  { code: "0105", name: "Mercantil" },
  { code: "0134", name: "Banesco" },
  { code: "0191", name: "Banco Nacional de Crédito" },
];

test("extrae banco por código, documento V/J, teléfono y monto de texto pegado", () => {
  const parsed = parsePastedPaymentData(
    "0134 0414-011-6525 V-20.500.000 Bs. 1.250,50",
    sampleBanks,
  );
  assert.deepEqual(parsed, {
    bankCode: "0134",
    documentType: "V",
    documentNumber: "20500000",
    phone: "04140116525",
    amount: "1.250,50",
  });
});

test("extrae banco por nombre, teléfono con +58 y RIF jurídico J", () => {
  const parsed = parsePastedPaymentData(
    "Mercantil\n+58 424-987-6543\nJ-401234567",
    sampleBanks,
  );
  assert.deepEqual(parsed, {
    bankCode: "0105",
    documentType: "J",
    documentNumber: "401234567",
    phone: "04249876543",
  });
});

test("devuelve objeto vacío cuando el texto no contiene datos de Pago Móvil", () => {
  assert.deepEqual(parsePastedPaymentData("hola mundo", sampleBanks), {});
});
