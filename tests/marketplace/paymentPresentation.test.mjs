import assert from "node:assert/strict";
import test from "node:test";

import {
  cleanPayerDocumentNumber,
  getMarketplacePaymentMethods,
  hasInitialPaymentDestination,
  isValidC2pOtp,
  isValidInitialPayment,
  parseC2pOtpResponse,
  parsePurchaseDestination,
  payerDocumentId,
  PAYER_DOCUMENT_TYPES,
} from "../../src/features/marketplace/paymentPresentation.ts";

const pagarA = {
  nombre: "Impulsa Venture Capital C.A.",
  documento: "J-00000000",
  telefono: "0424-000-0000",
  banco: "Banesco",
  cuenta: "01710000000000000000",
  tipoCuenta: "CORRIENTE",
};

test("parses purchase transfer details and always exposes all marketplace payment methods", () => {
  const destination = parsePurchaseDestination(pagarA);
  assert.equal(destination?.account, pagarA.cuenta);
  assert.deepEqual(getMarketplacePaymentMethods(), ["mobile", "transfer", "c2p"]);
  assert.deepEqual(getMarketplacePaymentMethods(), ["mobile", "transfer", "c2p"]);
});

test("parses the equivalent English payment-data response fields", () => {
  const destination = parsePurchaseDestination({
    bank: "Banesco",
    bankCode: "0134",
    taxId: "J-00000000",
    phone: "0424-000-0000",
    beneficiaryName: "Impulsa Venture Capital C.A.",
    account: "01710000000000000000",
    accountType: "CORRIENTE",
  });
  assert.deepEqual(destination, {
    bank: "Banesco",
    bankCode: "0134",
    taxId: "J-00000000",
    phone: "0424-000-0000",
    beneficiaryName: "Impulsa Venture Capital C.A.",
    account: "01710000000000000000",
    accountType: "CORRIENTE",
  });
});

test("checks that the selected external payment method has its required destination fields", () => {
  const mobileOnly = parsePurchaseDestination({ banco: "Banesco", documento: "J-00000000", telefono: "04240000000" });
  assert.equal(hasInitialPaymentDestination(mobileOnly, "mobile"), true);
  assert.equal(hasInitialPaymentDestination(mobileOnly, "transfer"), false);
  assert.equal(hasInitialPaymentDestination(null, "mobile"), false);
});

test("validates report payload fields, destination, schedule and payment window", () => {
  const destination = parsePurchaseDestination(pagarA);
  const payment = {
    method: "transfer",
    bank: "0171",
    phone: "04241112233",
    documentId: "V-12345678",
    reference: "12345678",
    date: "2020-10-10",
    amountBs: "17590.76",
    destination,
    sourceBanks: [{ code: "0171", name: "Banesco" }],
    paymentEnabled: true,
  };
  assert.equal(isValidInitialPayment(payment), true);
  assert.equal(isValidInitialPayment({ ...payment, destination: parsePurchaseDestination({ ...pagarA, cuenta: "" }) }), false);
  assert.equal(isValidInitialPayment({ ...payment, date: "2020-02-30" }), false);
  assert.equal(isValidInitialPayment({ ...payment, reference: "12" }), false);
  assert.equal(isValidInitialPayment({ ...payment, paymentEnabled: false }), false);
});

test("accepts only numeric C2P OTPs from 4 to 8 digits", () => {
  assert.equal(isValidC2pOtp("1234"), true);
  assert.equal(isValidC2pOtp("12345678"), true);
  assert.equal(isValidC2pOtp("123"), false);
  assert.equal(isValidC2pOtp("123456789"), false);
  assert.equal(isValidC2pOtp("12a4"), false);
});

test("accepts a confirmed C2P OTP response and supports OTP delivery by SMS", () => {
  assert.deepEqual(parseC2pOtpResponse({ solicitada: true, otp: "605410" }), { otp: "605410" });
  assert.deepEqual(parseC2pOtpResponse({ solicitada: true, otp: "" }), { otp: "" });
  assert.equal(parseC2pOtpResponse({ solicitada: false, otp: "605410" }), null);
  assert.equal(parseC2pOtpResponse({ solicitada: true, otp: "12x4" }), null);
  assert.equal(parseC2pOtpResponse({ id: "01919b3e-...", estado: "INICIAL_APROBADA", etapa: "ESPERANDO_FIRMAS", pagoInicial: { bs: "21038.35" } }), null);
});

test("el documento del pagador se elige de la lista V, E, J, P y G", () => {
  assert.deepEqual([...PAYER_DOCUMENT_TYPES], ["V", "E", "J", "P", "G"]);
});

test("el documento del pagador se compone con el tipo y solo los dígitos", () => {
  assert.equal(payerDocumentId("J", "123456789"), "J123456789");
  assert.equal(payerDocumentId("V", "12.345.678"), "V12345678");
  assert.equal(payerDocumentId("E", "1"), "E1");
});

test("sin número, el documento del pagador queda vacío porque es opcional", () => {
  assert.equal(payerDocumentId("V", ""), "");
  assert.equal(payerDocumentId("V", "abc"), "");
});

test("el número del documento admite como máximo 9 dígitos", () => {
  assert.equal(cleanPayerDocumentNumber("12a3456789"), "123456789");
  assert.equal(cleanPayerDocumentNumber("1234567890"), "123456789");
  assert.equal(payerDocumentId("G", "1234567890"), "G123456789");
});

test("el documento compuesto pasa la validación del reporte", () => {
  for (const type of PAYER_DOCUMENT_TYPES) {
    assert.match(payerDocumentId(type, "123456789"), /^[VEPJGCvepjgc]-?[0-9]{1,9}$/);
  }
});
