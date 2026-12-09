import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const { newBusinessHomeMocks } = await import("../../src/features/home/data/newBusinessHomeMocks.ts");
const { createNewBusinessHomeViewModel } = await import("../../src/features/home/newBusinessViewModel.ts");
const { parseCoreCycle, parseNewBusinessHomeData } = await import("../../src/features/home/newBusinessValidation.ts");

const corte = {
  fechaCorte: "2026-12-14",
  fechaLimitePago: "2026-12-21",
  pagoMinimo: { bs: "11091.07", usd: "11.84" },
  pagoTotal: { bs: "133092.84", usd: "142.14" },
  consumos: [{ id: "c-1", fecha: "2026-12-09", comercio: "Prueba TCP 619", monto: { bs: "112362.00", usd: "120.00" } }],
  totalConsumos: { bs: "112362.00", usd: "120.00" },
};

test("IMOV-619: el corte del Core se muestra con fechas, mínimo, total y consumos del período", () => {
  const cycle = parseCoreCycle(corte);
  assert.ok(cycle);
  const home = parseNewBusinessHomeData(JSON.parse(JSON.stringify({ ...newBusinessHomeMocks.active, cycle })));
  assert.ok(home, "el BFF reenvía el corte y el cliente lo vuelve a validar");
  const { cycle: view } = createNewBusinessHomeViewModel(home);
  assert.ok(view);
  assert.match(view.cutDate, /14/);
  assert.match(view.paymentDueDate, /21/);
  assert.match(view.minimumPayment, /11\.091,07/);
  assert.match(view.totalPayment, /133\.092,84/);
  assert.equal(view.consumptions.length, 1);
  assert.equal(view.consumptions[0].label, "Prueba TCP 619");
  assert.match(view.consumptionsTotal, /112\.362,00/);
});

test("IMOV-619: sin TCP no hay corte, y un corte mal formado no tumba el inicio", () => {
  assert.equal(parseCoreCycle(null), null);
  assert.equal(parseCoreCycle({ ...corte, fechaCorte: "14/12" }), null);
  assert.equal(createNewBusinessHomeViewModel(newBusinessHomeMocks.active).cycle, null);
});

test("IMOV-619: un ciclo sin cuotas no tiene fecha límite", () => {
  const cycle = parseCoreCycle({ ...corte, fechaLimitePago: null, consumos: [] });
  assert.ok(cycle);
  assert.equal(cycle.paymentDueDate, null);
});
