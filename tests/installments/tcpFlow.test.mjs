import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { createCalendarEntries } = await import(
  "../../src/features/installments/calendar.ts"
);
const { createInstructionRows } = await import(
  "../../src/features/installments/paymentInstructions.ts"
);
const {
  createAmountBreakdown,
  createPaymentChoices,
  getSelectedOption,
  normalizePaymentSelection,
  parsePaymentSelectionQuery,
  supportsPartialAmountOption,
} = await import("../../src/features/installments/paymentOptions.ts");
const { validateReportForm } = await import("../../src/features/installments/reportForm.ts");
const { createConsumptionDetailViewModel } = await import(
  "../../src/features/installments/presentation.ts"
);
const {
  parseCoreConsumptionDetail,
  parseCoreFinancings,
  parseCorePaymentData,
} = await import("../../src/features/installments/server/coreContracts.ts");
const {
  validateCreateInstallmentReportRequest,
  validateWalletInstallmentReportRequest,
} = await import("../../src/features/installments/server/requestValidation.ts");

async function fixture(name) {
  return JSON.parse(
    await readFile(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"),
  );
}

const banks = [{ code: "0171", name: "Banco Activo" }];

test("soporta estado ABONADA en contratos, detalle de consumo y calendario TCP", async () => {
  const financingsBody = await fixture("financiamientos");
  financingsBody.financiamientos[0].cuotas[0].estado = "ABONADA";
  const financings = parseCoreFinancings(financingsBody);
  assert.ok(financings);
  assert.equal(financings[0].installments[0].status, "ABONADA");

  const entries = createCalendarEntries(
    [{
      consumptionId: financings[0].consumptionId,
      label: financings[0].label,
      status: financings[0].status,
      totalInstallments: financings[0].totalInstallments,
      installments: financings[0].installments,
    }],
    "2026-10-01",
  );
  assert.equal(entries[0].status, "partial");
  assert.ok(entries[0].paymentHref);

  const overdueEntries = createCalendarEntries(
    [{
      consumptionId: financings[0].consumptionId,
      label: financings[0].label,
      status: "AL_DIA",
      totalInstallments: financings[0].totalInstallments,
      installments: financings[0].installments,
    }],
    "2026-10-10",
  );
  assert.equal(overdueEntries[0].status, "overdue");

  const detailBody = await fixture("consumo-detalle");
  detailBody.installments[0].status = "ABONADA";
  const detail = parseCoreConsumptionDetail(detailBody);
  assert.ok(detail);
  const viewModel = createConsumptionDetailViewModel(detail);
  assert.equal(viewModel.schedule[0].status.kind, "partial");
  assert.equal(viewModel.schedule[0].status.label, "Abonada");
  assert.equal(viewModel.schedule[0].isNext, true);
  assert.equal(viewModel.schedule[0].isPayable, true);
});

test("parsea e incluye commissions (Comisiones de corte) en el desglose", async () => {
  const body = await fixture("datos-pago-hoy");
  body.consumption.nextInstallment.breakdown.commissions = { bs: "1500.00", usd: "1.75" };
  body.consumption.nextInstallment.total = { bs: "35872.09", usd: "41.98" };

  const paymentData = parseCorePaymentData(body, banks);
  assert.ok(paymentData);
  assert.deepEqual(paymentData.quote.nextInstallment.breakdown.commissions, {
    bs: "1500.00",
    usd: "1.75",
  });

  const breakdown = createAmountBreakdown(paymentData.quote.nextInstallment);
  assert.deepEqual(breakdown.lines, [
    { label: "Capital", amount: "Bs. 34.372,09" },
    { label: "Comisiones de corte", amount: "Bs. 1.500,00" },
  ]);
});

test("MONTO: habilita abono libre en TCP y lo bloquea en wallet", async () => {
  const paymentData = parseCorePaymentData(await fixture("datos-pago-hoy"), banks);
  assert.ok(paymentData);

  const standardChoices = createPaymentChoices(paymentData.quote);
  assert.equal(standardChoices.choices.some((choice) => choice.kind === "MONTO"), false);

  const tcpChoices = createPaymentChoices(paymentData.quote, { allowPartialAmount: true });
  assert.ok(tcpChoices);
  assert.equal(tcpChoices.choices.at(-1)?.kind, "MONTO");
  assert.equal(tcpChoices.choices.at(-1)?.label, "Abonar otro monto");
  assert.deepEqual(normalizePaymentSelection(tcpChoices, { option: "MONTO" }), { option: "MONTO" });
  assert.deepEqual(parsePaymentSelectionQuery("MONTO", null), { option: "MONTO" });
  assert.equal(getSelectedOption(paymentData.quote, { option: "MONTO" }), paymentData.quote.allPending);

  const rowsWithoutAmount = createInstructionRows(paymentData.destination, null, "mobile");
  assert.equal(rowsWithoutAmount.some((row) => row.key === "amount"), false);

  const today = "2026-09-24";
  const validPartial = validateCreateInstallmentReportRequest({
    option: "MONTO",
    amountBs: "500.00",
    senderBank: "0171",
    senderPhone: "04141234567",
    paymentDate: today,
    bankReference: "123456",
  }, today);
  assert.equal(validPartial.ok, true);
  assert.equal(validPartial.value.option, "MONTO");

  const invalidPartialWithCount = validateCreateInstallmentReportRequest({
    option: "MONTO",
    installmentCount: 1,
    amountBs: "500.00",
    senderBank: "0171",
    senderPhone: "04141234567",
    paymentDate: today,
    bankReference: "123456",
  }, today);
  assert.deepEqual(invalidPartialWithCount, { ok: false, error: "invalid_request" });

  const invalidWalletPartial = validateWalletInstallmentReportRequest({
    option: "MONTO",
    pago: {
      walletOrigen: "TWallet",
      correo: "a@b.co",
      hashTransaccion: "0xabc",
      fechaPago: today,
      montoUsdt: 10,
    },
  }, today);
  assert.deepEqual(invalidWalletPartial, { ok: false });

  // Con comisiones en cero en marca default, no habilita MONTO.
  const zeroCommQuote = structuredClone(paymentData.quote);
  zeroCommQuote.allPending.breakdown.commissions = { bs: "0.00", usd: "0.00" };
  assert.equal(supportsPartialAmountOption("default", zeroCommQuote), false);
  assert.equal(supportsPartialAmountOption("la-mundial", zeroCommQuote), true);

  const partialValidation = validateReportForm(
    {
      senderBank: "0171",
      bankReference: "123456",
      paymentDate: today,
      payerDocument: "V-12345678",
      senderPhone: "04141234567",
      amount: "100,00",
      confirmed: false,
    },
    {
      sourceBanks: banks,
      today,
      minDate: "2026-09-22",
      expectedAmountBs: null,
      isPartialAmount: true,
    },
  );
  assert.equal(partialValidation.confirmed, "Confirma el monto que transferiste.");

  const moraSchedule = [{
    consumptionId: "01a0cb0e-8dcf-70d3-a1cf-bd74d4efaeb3",
    label: "Seguro",
    status: "VENCIDO_CON_MORA",
    totalInstallments: 2,
    installments: [
      { installmentId: "01a0cb0e-8dcf-70d3-a1cf-bd74d4efaeb1", number: 1, dueDate: "2026-09-21", amount: { bs: "100.00", usd: "1.00" }, status: "EN_MORA", paidOn: null },
      { installmentId: "01a0cb0e-8dcf-70d3-a1cf-bd74d4efaeb2", number: 2, dueDate: "2026-10-21", amount: { bs: "100.00", usd: "1.00" }, status: "PENDIENTE", paidOn: null },
    ],
  }];
  const standardMora = createCalendarEntries(moraSchedule, "2026-09-24");
  const tcpMora = createCalendarEntries(moraSchedule, "2026-09-24", { allowPartialMora: true });
  assert.match(standardMora[0].paymentHref, /option=TODAS/);
  assert.match(tcpMora[0].paymentHref, /option=PROXIMA/);
});
