import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// 1dfppz4ky1p: cuotas de una compra del marketplace pagadas con wallet USDT más el IGTF.

const { parseCorePaymentData, parseCoreProblem } = await import("../../src/features/installments/server/coreContracts.ts");
const { createWalletInstallmentReportInCore } = await import("../../src/features/installments/server/coreInstallments.ts");
const { getInstallmentsFailureResponse } = await import("../../src/features/installments/server/installmentsFailure.ts");
const { validateWalletInstallmentReportRequest } = await import("../../src/features/installments/server/requestValidation.ts");
const { parseInstallmentsBffError, parsePaymentData } = await import("../../src/features/installments/contractValidation.ts");
const { getAvailableMethods, getWalletOffer } = await import("../../src/features/installments/paymentInstructions.ts");
const { getSelectedOption } = await import("../../src/features/installments/paymentOptions.ts");
const { toWalletReportRequest } = await import("../../src/features/installments/reportForm.ts");
const { createWalletSuccessRows, getReportFailure, getWalletReportMessage } = await import("../../src/features/installments/reportOutcome.ts");
const { walletReportErrors } = await import("../../src/features/marketplace/paymentPresentation.ts");

const banks = [{ code: "0171", name: "Banco Activo" }];
const roundTrip = (value) => JSON.parse(JSON.stringify(value));
const fixture = async () => JSON.parse(
  await readFile(new URL("./fixtures/datos-pago-hoy.json", import.meta.url), "utf8"),
);

const pagarConWallet = {
  direccion: "TQ5vWallet",
  red: "TRC20",
  proveedor: "CRIXTO",
  igtfPorcentaje: "3.00",
  correoRegistro: "ana@prueba.local",
};
// Lo mínimo por opción, según cuántas cuotas cubre: deuda al centavo hacia arriba + 3 % de IGTF.
const minimum = {
  1: { montoUsd: "40.23", igtfUsd: "1.21", totalUsdt: "41.44" },
  2: { montoUsd: "80.46", igtfUsd: "2.41", totalUsdt: "82.87" },
  3: { montoUsd: "120.68", igtfUsd: "3.62", totalUsdt: "124.30" },
};

/** La respuesta de `datos-pago` de una cuota del marketplace con wallet de cobro. */
async function marketplaceBody() {
  const body = await fixture();
  const withWallet = (option) => option && { ...option, wallet: minimum[option.installmentCount] };
  body.consumption = {
    ...body.consumption,
    nextInstallment: withWallet(body.consumption.nextInstallment),
    allPending: withWallet(body.consumption.allPending),
    options: body.consumption.options.map(withWallet),
    pagarConWallet,
  };
  return body;
}

test("la oferta de wallet sale de pagarConWallet más el mínimo de la opción elegida", async () => {
  const data = parseCorePaymentData(await marketplaceBody(), banks);
  assert.deepEqual(data.wallet, {
    address: "TQ5vWallet",
    network: "TRC20",
    provider: "CRIXTO",
    igtfPercent: "3.00",
    registeredEmail: "ana@prueba.local",
  });
  assert.deepEqual(data.quote.nextInstallment.wallet, { amountUsd: "40.23", igtfUsd: "1.21", totalUsdt: "41.44" });
  // El navegador vuelve a validar lo que manda el BFF y llega igual.
  assert.deepEqual(parsePaymentData(roundTrip(data)), data);

  const offer = (selection) => getWalletOffer(data.wallet, getSelectedOption(data.quote, selection));
  assert.deepEqual(offer({ option: "PROXIMA" }), {
    address: "TQ5vWallet",
    network: "TRC20",
    provider: "CRIXTO",
    igtfPercent: "3.00",
    registeredEmail: "ana@prueba.local",
    amountUsd: "40.23",
    igtfUsd: "1.21",
    totalUsdt: "41.44",
  });
  assert.equal(offer({ option: "CUOTAS", installmentCount: 2 }).totalUsdt, "82.87");
  assert.equal(offer({ option: "TODAS" }).totalUsdt, "124.30");
  assert.deepEqual(getAvailableMethods(data.destination, true), ["mobile", "transfer", "wallet"]);
});

test("sin pagarConWallet (cuotas de Impúlsate Móvil) la wallet no se ofrece", async () => {
  const data = parseCorePaymentData(await fixture(), banks);
  assert.equal("wallet" in data, false);
  assert.equal("wallet" in data.quote.nextInstallment, false);
  assert.equal(getWalletOffer(data.wallet, data.quote.nextInstallment), null);
  assert.deepEqual(getAvailableMethods(data.destination, false), ["mobile", "transfer"]);

  // Con el mínimo por opción pero sin la wallet de cobro, o con una wallet incompleta, tampoco.
  const body = await marketplaceBody();
  delete body.consumption.pagarConWallet;
  const sinCuenta = parseCorePaymentData(body, banks);
  assert.equal(getWalletOffer(sinCuenta.wallet, sinCuenta.quote.nextInstallment), null);
  const incompleta = await marketplaceBody();
  incompleta.consumption.pagarConWallet = { ...pagarConWallet, direccion: "" };
  assert.equal(parseCorePaymentData(incompleta, banks).wallet, undefined);
});

const pago = {
  walletOrigen: "TWalletCliente",
  correo: "ana@prueba.local",
  hashTransaccion: "0xabc123",
  fechaPago: "2026-11-18",
  montoUsdt: 50,
};

test("el BFF solo deja pasar al Core un reporte con wallet bien formado", () => {
  const today = "2026-11-18";
  const valid = (body) => validateWalletInstallmentReportRequest(body, today);

  assert.deepEqual(valid({ option: "PROXIMA", pago }), { ok: true, value: { option: "PROXIMA", pago } });
  assert.deepEqual(valid({ option: "CUOTAS", installmentCount: 2, pago }).value, { option: "CUOTAS", installmentCount: 2, pago });
  const captura = { nombreArchivo: "c.png", contenidoBase64: "iVBORw0K" };
  assert.deepEqual(valid({ option: "TODAS", pago: { ...pago, captura } }).value.pago.captura, captura);

  assert.equal(valid({ option: "CUOTAS", pago }).ok, false);
  assert.equal(valid({ option: "PROXIMA", installmentCount: 1, pago }).ok, false);
  assert.equal(valid({ option: "OTRA", pago }).ok, false);
  assert.equal(valid({ option: "PROXIMA", pago: { ...pago, fechaPago: "2026-11-19" } }).ok, false);
  assert.equal(valid({ option: "PROXIMA", pago: { ...pago, hashTransaccion: "" } }).ok, false);
  assert.equal(valid({ option: "PROXIMA", pago: { ...pago, montoUsdt: "50" } }).ok, false);
  assert.equal(valid({ option: "PROXIMA", pago: { ...pago, captura: { ...captura, contenidoBase64: "%%%" } } }).ok, false);
  assert.equal(valid({ option: "PROXIMA" }).ok, false);
  assert.equal(valid(null).ok, false);
});

test("el reporte con wallet llega a Core con la opción, el consumo y el pago", async () => {
  assert.deepEqual(toWalletReportRequest({ option: "CUOTAS", installmentCount: 2 }, pago), { option: "CUOTAS", installmentCount: 2, pago });
  assert.deepEqual(toWalletReportRequest({ option: "PROXIMA" }, pago), { option: "PROXIMA", pago });

  const originalFetch = globalThis.fetch;
  const originalCoreApiUrl = process.env.CORE_API_URL;
  const calls = [];
  process.env.CORE_API_URL = "https://core.example.test";
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    // Core responde como el reporte en Bs, con banco, teléfono y referencia nulos.
    return Response.json({
      id: "01a0d7be-27a2-7e3a-9927-2193fa628468",
      amount: { bs: "34372.09", usd: "40.23" },
      reportedAmount: "42752.40",
      installments: [],
      senderBank: null,
      senderPhone: null,
      paymentDate: "2026-11-18",
      bankReference: null,
      status: "PENDIENTE",
      reportedAt: "2026-11-18T14:00:00Z",
      receipt: null,
    }, { status: 201 });
  };
  try {
    const consumptionId = "01a0cb0e-8dcf-70d3-a1cf-bd74d4efaeb3";
    const result = await createWalletInstallmentReportInCore(
      "token",
      consumptionId,
      toWalletReportRequest({ option: "CUOTAS", installmentCount: 2 }, pago),
      new AbortController().signal,
    );
    assert.equal(calls[0].url, "https://core.example.test/api/impulsate-movil/reportes-pago/wallet");
    assert.deepEqual(calls[0].body, { consumptionId, option: "CUOTAS", installmentCount: 2, pago });
    assert.equal(result.receiptAttached, false);

    const rows = createWalletSuccessRows({
      consumptionLabel: "Nevera",
      installmentsLabel: "Cuotas 01 a 02",
      walletOrigen: pago.walletOrigen,
      hashTransaccion: pago.hashTransaccion,
      montoUsdt: pago.montoUsdt,
      result,
    });
    assert.deepEqual(rows.map((row) => row.label), ["Producto", "Cuota reportada", "Wallet de origen", "Hash (TXID)", "Fecha", "Monto enviado"]);
    assert.equal(rows.at(-1).value, "USDT 50,00");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCoreApiUrl === undefined) delete process.env.CORE_API_URL;
    else process.env.CORE_API_URL = originalCoreApiUrl;
  }
});

test("los errores del pago con wallet llegan al navegador con su motivo", () => {
  const map = (status, code, extra = {}) => getInstallmentsFailureResponse({
    type: "http",
    status,
    problem: parseCoreProblem({ code, ...extra }),
  });

  const tooLow = map(422, "MONTO_NO_COINCIDE", { montoMinimoUsdt: "41.44" });
  assert.deepEqual(tooLow, { status: 400, body: { error: "wallet_amount_too_low", minimumUsdt: "41.44" } });
  assert.equal(parseInstallmentsBffError(tooLow.body).minimumUsdt, "41.44");
  assert.deepEqual(map(409, "HASH_USADO"), { status: 409, body: { error: "hash_used" } });
  assert.deepEqual(map(409, "WALLET_NO_CONFIGURADA"), { status: 409, body: { error: "wallet_unavailable" } });
  assert.deepEqual(map(422, "NO_ES_MARKETPLACE"), { status: 409, body: { error: "wallet_unavailable" } });
  assert.deepEqual(map(409, "REPORTE_PENDIENTE"), { status: 409, body: { error: "report_pending" } });
  assert.deepEqual(map(422, "SIN_TASA_BCV"), { status: 400, body: { error: "rate_unavailable" } });
  assert.deepEqual(map(422, "PAGO_WALLET_INVALIDO"), { status: 400, body: { error: "invalid_request" } });
  assert.deepEqual(map(400, "CAPTURA_INVALIDA"), { status: 400, body: { error: "invalid_payment_support" } });

  assert.equal(getWalletReportMessage("wallet_amount_too_low", "41.44"), "El monto no alcanza: son al menos USDT 41,44 con el IGTF.");
  assert.match(getWalletReportMessage("hash_used", null), /hash ya se informó/);
  assert.equal(getWalletReportMessage("report_pending", null), null);
  assert.equal(getReportFailure("wallet_unavailable", { expectedAmountBs: null, reportedAmountBs: null }).canRetry, false);
});

test("en las cuotas se puede enviar igual o más que el mínimo, nunca menos", () => {
  const errors = (amountUsdt) => walletReportErrors(
    { wallet: "TWallet", email: "ana@prueba.local", hash: "0xabc", date: "2026-11-18", amountUsdt },
    "2026-11-18",
    "41.44",
  ).amountUsdt;
  assert.equal(errors("41.44"), "");
  assert.equal(errors("100"), "");
  assert.equal(errors("41.43"), "El mínimo es USDT 41,44 con el IGTF.");
  // La inicial no pasa el mínimo y conserva su validación.
  assert.equal(walletReportErrors({ wallet: "T", email: "a@b.co", hash: "x", date: "2026-11-18", amountUsdt: "1" }, "2026-11-18").amountUsdt, "");
});
