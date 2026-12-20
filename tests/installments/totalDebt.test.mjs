import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const { validateTotalDebtRequest, isTotalDebtAction } = await import(
  "../../src/features/installments/server/totalDebtValidation.ts"
);
const { parseTotalDebtQuote, parseTotalDebtPaymentResult, parseTotalDebtOtpResult, isDebtCleared } = await import(
  "../../src/features/installments/totalDebt.ts"
);
const { getTotalDebtQuoteFromCore, payTotalDebtInCore } = await import(
  "../../src/features/installments/server/totalDebt.ts"
);

const lineaId = "5bd51eed-aae7-4b11-bf07-e12894ae655f";
const today = "2026-12-19";
const c2pBase = { lineaId, amount: "9363.52", senderBank: "0134", senderPhone: "04141122556", payerDocument: "V20500000" };
const reportBase = {
  lineaId,
  amount: "9363.52",
  bankCode: "0134",
  senderPhone: "04141122556",
  paymentDate: "2026-12-17",
  bankReference: "00123456",
};

const quoteBody = {
  tieneDeuda: true,
  total: { bs: "9363.52", usd: "100.00" },
  cantidadConsumos: 2,
  tieneReportePendiente: false,
  consumos: [
    { consumptionId: "01919b3e-7c2a-7d10-9f3e-2b6c8a4d5e71", label: "Farmatodo", total: { bs: "5000.00", usd: "53.40" } },
    { consumptionId: "01919b40-1122-7a00-8b11-9c8d7e6f5a4b", label: "Mercado", total: { bs: "4363.52", usd: "46.60" } },
  ],
  datosBancarios: { bancoCodigo: "0171", telefono: "04140000000", documento: "J500000001", titular: "Impulsa" },
};

test("solo se aceptan las acciones otp, c2p y reporte", () => {
  assert.equal(isTotalDebtAction("otp"), true);
  assert.equal(isTotalDebtAction("c2p"), true);
  assert.equal(isTotalDebtAction("reporte"), true);
  assert.equal(isTotalDebtAction("anular"), false);
});

test("el OTP usa senderBank y descarta campos que no son del contrato", () => {
  assert.deepEqual(validateTotalDebtRequest("otp", { ...c2pBase, otp: "1", extra: "x", consumptionId: "y" }, today), {
    ok: true,
    value: c2pBase,
  });
});

test("el cobro C2P exige el OTP", () => {
  assert.equal(validateTotalDebtRequest("c2p", c2pBase, today).ok, false);
  assert.deepEqual(validateTotalDebtRequest("c2p", { ...c2pBase, otp: "123456" }, today), {
    ok: true,
    value: { ...c2pBase, otp: "123456" },
  });
});

test("el reporte usa bankCode, fecha no futura y referencia numérica", () => {
  assert.deepEqual(validateTotalDebtRequest("reporte", reportBase, today), { ok: true, value: reportBase });
  assert.equal(validateTotalDebtRequest("reporte", { ...reportBase, paymentDate: "2026-12-20" }, today).ok, false);
  assert.equal(validateTotalDebtRequest("reporte", { ...reportBase, bankReference: "ABC" }, today).ok, false);
  assert.equal(
    validateTotalDebtRequest("reporte", { ...reportBase, bankCode: undefined, senderBank: "0134" }, today).ok,
    false,
  );
});

test("rechaza montos en cero, sin dos decimales, teléfonos y documentos inválidos", () => {
  for (const patch of [
    { amount: "0.00" },
    { amount: "0" },
    { amount: "9363.5" },
    { amount: 9363.52 },
    { senderPhone: "1234" },
    { senderBank: "134" },
    { payerDocument: "X123" },
    { lineaId: "no-uuid" },
  ]) {
    assert.equal(validateTotalDebtRequest("otp", { ...c2pBase, ...patch }, today).ok, false, JSON.stringify(patch));
  }
});

test("interpreta la cotización del contrato", () => {
  const quote = parseTotalDebtQuote(quoteBody);
  assert.equal(quote.total.bs, "9363.52");
  assert.equal(quote.consumos.length, 2);
  assert.equal(quote.datosBancarios.bancoCodigo, "0171");
  assert.deepEqual(parseTotalDebtQuote({ ...quoteBody, tieneDeuda: false, total: { bs: "0.00", usd: "0.00" }, consumos: [], datosBancarios: undefined }), {
    tieneDeuda: false,
    total: { bs: "0.00", usd: "0.00" },
    cantidadConsumos: 2,
    tieneReportePendiente: false,
    consumos: [],
    datosBancarios: null,
  });
  assert.equal(parseTotalDebtQuote({ ...quoteBody, total: null }), null);
});

test("el OTP de la respuesta de Core nunca pasa al navegador", () => {
  assert.deepEqual(parseTotalDebtOtpResult({ requested: true, otp: "123456" }), { requested: true });
});

test("distingue pago aprobado total, aprobado parcial y en revisión", () => {
  const approved = parseTotalDebtPaymentResult({
    reporte: { id: "1", reportCode: "IMPULSA-00000100", status: "APROBADO" },
    consumosAnulados: [],
    deudaRestante: { bs: "0.00", usd: "0.00" },
    idempotente: false,
  });
  assert.equal(approved.status, "APROBADO");
  assert.equal(isDebtCleared(approved), true);

  const partial = parseTotalDebtPaymentResult({
    reporte: { status: "APROBADO" },
    deudaRestante: { bs: "10.00", usd: "0.11" },
  });
  assert.equal(isDebtCleared(partial), false);

  assert.equal(parseTotalDebtPaymentResult({ reporte: { status: "EN_REVISION" } }).status, "PENDIENTE");
  assert.equal(isDebtCleared(parseTotalDebtPaymentResult({ reporte: { status: "APROBADO" } })), false);
});

async function withCore(handler, run) {
  const originalFetch = globalThis.fetch;
  const originalCoreApiUrl = process.env.CORE_API_URL;
  const calls = [];
  process.env.CORE_API_URL = "https://core.example.test";
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init);
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCoreApiUrl === undefined) delete process.env.CORE_API_URL;
    else process.env.CORE_API_URL = originalCoreApiUrl;
  }
}

test("un 401 de Core sin cuerpo se informa como 401 para renovar la sesión", async () => {
  await withCore(() => new Response(null, { status: 401 }), async () => {
    await assert.rejects(
      getTotalDebtQuoteFromCore("token", lineaId, null, new AbortController().signal),
      (error) => error.type === "http" && error.status === 401,
    );
  });
});

test("el cobro envía la clave de idempotencia y solo los campos validados", async () => {
  const key = "0b8f3a3e-2f4b-4c1a-9a51-6f1f0b7f2c11";
  await withCore(
    () => Response.json({ reporte: { reportCode: "IMPULSA-1", status: "APROBADO" }, deudaRestante: { bs: "0.00", usd: "0.00" } }, { status: 201 }),
    async (calls) => {
      const body = { ...c2pBase, otp: "123456" };
      const result = await payTotalDebtInCore("token", "c2p", body, key, new AbortController().signal);
      assert.equal(result.status, "APROBADO");
      assert.equal(calls[0].url, "https://core.example.test/api/impulsate-movil/pago-total/c2p");
      assert.equal(calls[0].init.headers["Idempotency-Key"], key);
      assert.deepEqual(JSON.parse(calls[0].init.body), body);
    },
  );
});
