import assert from "node:assert/strict";
import test from "node:test";

import { getMarketplacePaymentMethods, parseWalletOffer, walletReceiptError, walletReportErrors } from "../../src/features/marketplace/paymentPresentation.ts";
import { isWalletInitialPaymentRequest } from "../../src/features/marketplace/contractValidation.ts";

// 86e3pyza5: la inicial del marketplace pagada con wallet digital USDT más el IGTF.

const oferta = { direccion: "TQ5vWallet", red: "TRC20", proveedor: "CRIXTO", montoUsd: "330.00", igtfPorcentaje: "3.00", igtfUsd: "9.90", totalUsdt: "339.90", correoRegistro: "ana@prueba.local" };

test("la oferta de wallet se lee de pagarConWallet; sin ella la wallet no se ofrece", () => {
  const wallet = parseWalletOffer(oferta);
  assert.equal(wallet?.address, "TQ5vWallet");
  assert.equal(wallet?.totalUsdt, "339.90");
  assert.equal(wallet?.registeredEmail, "ana@prueba.local");
  assert.equal(parseWalletOffer({ ...oferta, proveedor: undefined })?.provider, "CRIXTO");
  assert.equal(parseWalletOffer(null), null);
  assert.equal(parseWalletOffer({ ...oferta, direccion: "" }), null);
  assert.equal(parseWalletOffer({ ...oferta, totalUsdt: "abc" }), null);
  assert.deepEqual(getMarketplacePaymentMethods(true), ["mobile", "transfer", "c2p", "wallet"]);
  assert.deepEqual(getMarketplacePaymentMethods(false), ["mobile", "transfer", "c2p"]);
});

test("el reporte exige wallet, correo, hash, fecha de hoy o antes y un monto; la captura es JPG, PNG o PDF de hasta 5 MB", () => {
  const ok = walletReportErrors({ wallet: "TWallet", email: "ana@prueba.local", hash: "0xabc", date: "2026-11-18", amountUsdt: "339.90" }, "2026-11-18");
  assert.ok(Object.values(ok).every((message) => message === ""));
  const mal = walletReportErrors({ wallet: "T W", email: "no", hash: " ", date: "2026-11-19", amountUsdt: "0" }, "2026-11-18");
  assert.equal(mal.wallet, "La wallet no lleva espacios.");
  assert.equal(mal.email, "Ingresa un correo válido.");
  assert.equal(mal.hash, "Ingresa el hash de la transacción.");
  assert.equal(mal.date, "La fecha no puede ser futura.");
  assert.equal(mal.amountUsdt, "Ingresa el monto que enviaste.");
  assert.equal(walletReportErrors({ wallet: "", email: "a@b.co", hash: "x", date: "", amountUsdt: "1" }, "2026-11-18").date, "Ingresa la fecha de la operación.");

  assert.equal(walletReceiptError({ type: "image/png", size: 1000 }), "");
  assert.equal(walletReceiptError({ type: "application/pdf", size: 5 * 1024 * 1024 }), "");
  assert.equal(walletReceiptError({ type: "image/gif", size: 10 }), "La captura tiene que ser JPG, PNG o PDF.");
  assert.equal(walletReceiptError({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 }), "La captura pasa de 5 MB.");
});

test("el BFF solo deja pasar al Core un pago con wallet bien formado", () => {
  const cuerpo = { walletOrigen: "TWallet", correo: "ana@prueba.local", hashTransaccion: "0xabc", fechaPago: "2026-11-18", montoUsdt: 339.9 };
  assert.equal(isWalletInitialPaymentRequest(cuerpo), true);
  assert.equal(isWalletInitialPaymentRequest({ ...cuerpo, captura: { nombreArchivo: "c.png", contenidoBase64: "iVBORw0K" } }), true);
  assert.equal(isWalletInitialPaymentRequest({ ...cuerpo, captura: { nombreArchivo: "c.png", contenidoBase64: "%%%" } }), false);
  assert.equal(isWalletInitialPaymentRequest({ ...cuerpo, montoUsdt: "339.90" }), false);
  assert.equal(isWalletInitialPaymentRequest({ ...cuerpo, hashTransaccion: "" }), false);
  assert.equal(isWalletInitialPaymentRequest({ ...cuerpo, fechaPago: "18/11/2026" }), false);
  assert.equal(isWalletInitialPaymentRequest({ ...cuerpo, walletOrigen: "x".repeat(121) }), false);
  assert.equal(isWalletInitialPaymentRequest(null), false);
});
