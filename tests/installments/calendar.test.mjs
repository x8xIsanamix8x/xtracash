import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const {
  addMonths,
  buildMonth,
  createCalendarEntries,
  createDaySummary,
  dayAccessibleName,
  getInitialDate,
  groupByDate,
  monthTitle,
  selectableYears,
} = await import("../../src/features/installments/calendar.ts");

let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

function installment(number, dueDate, status = "PENDIENTE", bs = "1000.00", paidOn = null) {
  return { installmentId: uuid(), number, dueDate, amount: { bs, usd: "1.00" }, status, paidOn };
}

function schedule(label, installments, status = "AL_DIA") {
  return { consumptionId: uuid(), label, status, totalInstallments: installments.length, installments };
}

const today = "2026-11-01";
const entriesOf = (schedules, at = today) => createCalendarEntries(schedules, at);

test("B-1: una compra de 3 cuotas ocupa 3 días y la pagada sigue visible", () => {
  const mascota = schedule("Mascota", [
    installment(1, "2026-11-02", "PAGADA", "17590.76", "2026-11-02"),
    installment(2, "2026-11-09"),
    installment(3, "2026-11-16"),
  ]);
  const entries = entriesOf([mascota]);
  const byDate = groupByDate(entries);
  assert.deepEqual([...byDate.keys()], ["2026-11-02", "2026-11-09", "2026-11-16"]);
  assert.deepEqual(entries.map((entry) => entry.status), ["paid", "next", "pending"]);
  assert.equal(entries[0].paymentHref, null);
  assert.equal(entries[1].paymentHref, `/installments/${mascota.consumptionId}/payment?option=PROXIMA&from=list`);
});

test("D-5: la próxima son todas las sin pagar del vencimiento más cercano, de cualquier compra", () => {
  const entries = entriesOf([
    schedule("Mascota", [installment(1, "2026-11-24"), installment(2, "2026-12-24")]),
    schedule("Celular", [installment(1, "2026-11-24")]),
  ]);
  assert.deepEqual(entries.map((entry) => entry.status), ["next", "pending", "next"]);
});

test("vencidas en rojo: Vencida o En mora según la compra; la próxima sigue siendo la futura", () => {
  const entries = entriesOf([
    schedule("A", [installment(1, "2026-10-20", "VENCIDA"), installment(2, "2026-11-20")]),
    schedule("B", [installment(1, "2026-10-21", "VENCIDA")], "VENCIDO_CON_MORA"),
    schedule("C", [installment(1, "2026-10-22", "EN_MORA"), installment(2, "2026-11-22", "EN_REVISION")]),
  ]);
  assert.deepEqual(entries.map((entry) => entry.status), ["overdue", "next", "late", "late", "review"]);
  assert.match(entries[2].paymentHref, /option=TODAS/);
  assert.equal(entries[4].paymentHref, null);
});

test("una compra con un pago en revisión no se puede pagar; en mora se paga todo", () => {
  const revisada = schedule("Revisada", [installment(1, "2026-11-05", "EN_REVISION"), installment(2, "2026-11-20")]);
  const morosa = schedule("Morosa", [installment(1, "2026-10-05", "VENCIDA"), installment(2, "2026-11-20")], "VENCIDO_CON_MORA");
  const entries = entriesOf([revisada, morosa]);
  assert.deepEqual(entries.map((entry) => entry.status), ["review", "next", "late", "next"]);
  assert.equal(entries[1].paymentHref, null);
  assert.match(entries[3].paymentHref, /option=TODAS/);

  // El día 20 tiene las dos: el botón usa la que sí se puede pagar.
  const summary = createDaySummary("2026-11-20", groupByDate(entries), today);
  assert.equal(summary.primaryAction.href, entries[3].paymentHref);
  assert.equal(summary.instructionsHref, `/installments/${morosa.consumptionId}`);

  // Día solo con la compra en revisión: sin botones.
  const blocked = createDaySummary("2026-11-05", groupByDate(entries), today);
  assert.equal(blocked.primaryAction, null);
});

test("D-1: el día toma el estado más urgente y los puntos cuentan las cuotas (+ con más de 3)", () => {
  const entries = entriesOf([
    schedule("A", [installment(1, "2026-11-05", "PAGADA", "1.00", "2026-11-05"), installment(2, "2026-11-19")]),
    schedule("B", [installment(1, "2026-11-05")]),
    schedule("C", [installment(1, "2026-11-19")]),
    schedule("D", [installment(1, "2026-11-19")]),
    schedule("E", [installment(1, "2026-11-19")]),
    schedule("F", [installment(1, "2026-11-30", "EN_REVISION")]),
  ]);
  const month = buildMonth({ year: 2026, month: 11 }, groupByDate(entries), today).flat();
  const day = (n) => month.find((cell) => cell.inMonth && cell.day === n);
  assert.deepEqual(
    { status: day(5).status, count: day(5).count, dots: day(5).dots, more: day(5).more },
    { status: "next", count: 2, dots: 2, more: false },
  );
  assert.deepEqual(
    { status: day(19).status, count: day(19).count, dots: day(19).dots, more: day(19).more },
    { status: "pending", count: 4, dots: 3, more: true },
  );
  assert.deepEqual({ status: day(30).status, dots: day(30).dots }, { status: "review", dots: 0 });
  assert.deepEqual({ status: day(6).status, count: day(6).count }, { status: null, count: 0 });
  assert.equal(day(1).isToday, true);
});

test("el mes va de domingo a sábado con los días vecinos fuera del mes", () => {
  // Noviembre 2026 empieza en domingo: 5 semanas exactas.
  const nov = buildMonth({ year: 2026, month: 11 }, new Map(), today);
  assert.equal(nov.length, 5);
  assert.equal(nov[0][0].date, "2026-11-01");
  assert.equal(nov[4][6].date, "2026-12-05");
  assert.equal(nov[4][6].inMonth, false);

  // Agosto 2026 empieza en sábado: 6 semanas.
  const aug = buildMonth({ year: 2026, month: 8 }, new Map(), today);
  assert.equal(aug.length, 6);
  assert.equal(aug[0][6].date, "2026-08-01");
  assert.equal(aug[0][0].inMonth, false);

  // Febrero bisiesto.
  const feb = buildMonth({ year: 2028, month: 2 }, new Map(), today).flat().filter((cell) => cell.inMonth);
  assert.equal(feb.length, 29);

  // Las cuotas de días vecinos no se pintan en el mes que se ve.
  const entries = entriesOf([schedule("A", [installment(1, "2026-12-03")])]);
  const cell = buildMonth({ year: 2026, month: 11 }, groupByDate(entries), today).flat()
    .find((item) => item.date === "2026-12-03");
  assert.equal(cell.status, null);
});

test("cambio de mes y de año, y títulos", () => {
  assert.deepEqual(addMonths({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 });
  assert.deepEqual(addMonths({ year: 2027, month: 1 }, -1), { year: 2026, month: 12 });
  assert.deepEqual(addMonths({ year: 2026, month: 11 }, -23), { year: 2024, month: 12 });
  assert.equal(monthTitle({ year: 2026, month: 11 }), "Noviembre 2026");
});

test("D-6: día inicial: la próxima; si no, la vencida más vieja; sin nada por pagar, hoy", () => {
  const withNext = entriesOf([schedule("A", [installment(1, "2026-11-09"), installment(2, "2026-11-30")])]);
  assert.equal(getInitialDate(withNext, today), "2026-11-09");

  const onlyOverdue = entriesOf([
    schedule("A", [installment(1, "2026-10-20", "VENCIDA"), installment(2, "2026-10-10", "VENCIDA")]),
  ]);
  assert.equal(getInitialDate(onlyOverdue, today), "2026-10-10");

  const allPaid = entriesOf([
    schedule("A", [installment(1, "2026-10-20", "PAGADA", "1.00", "2026-10-19")]),
  ]);
  assert.equal(getInitialDate(allPaid, today), today);
  assert.equal(getInitialDate([], today), today);
});

test("CA3: una cuota, título y tarjeta", () => {
  const mascota = schedule("Mascota", [
    installment(1, "2026-11-02", "PAGADA", "17590.76", "2026-11-02"),
    installment(2, "2026-11-09", "PENDIENTE", "17590.76"),
    installment(3, "2026-11-19", "PENDIENTE", "17590.76"),
  ]);
  const byDate = groupByDate(entriesOf([mascota]));

  const next = createDaySummary("2026-11-09", byDate, today);
  assert.equal(next.title, "Cuota del 9 de noviembre");
  assert.equal(next.totalLabel, null);
  assert.deepEqual(
    (({ title, numberLabel, amountLabel, statusLabel, dueLabel, month, dayLabel }) => (
      { title, numberLabel, amountLabel, statusLabel, dueLabel, month, dayLabel }
    ))(next.entries[0]),
    {
      title: "Mascota",
      numberLabel: "Cuota 2 de 3",
      amountLabel: "Bs. 17.590,76",
      statusLabel: "Próxima",
      dueLabel: "Vence en 8 días",
      month: "NOV",
      dayLabel: "09",
    },
  );
  assert.deepEqual(next.primaryAction, {
    label: "Pagar cuota",
    href: `/installments/${mascota.consumptionId}/payment?option=PROXIMA&from=list`,
  });
  assert.equal(next.instructionsHref, `/installments/${mascota.consumptionId}`);

  const pending = createDaySummary("2026-11-19", byDate, today, "/marketplace/cuotas");
  assert.equal(pending.primaryAction.label, "Adelantar cuota");
  assert.equal(pending.instructionsHref, `/marketplace/cuotas/${mascota.consumptionId}`);

  const paid = createDaySummary("2026-11-02", byDate, today);
  assert.equal(paid.entries[0].dueLabel, "Pagada el 2 nov");
  assert.equal(paid.primaryAction, null);
  assert.equal(paid.instructionsHref, null);
});

test("CA3: varias compras el mismo día, orden por urgencia y total solo de lo no pagado (D-7)", () => {
  const byDate = groupByDate(entriesOf([
    schedule("Mascota", [installment(1, "2026-11-24", "PAGADA", "500.00", "2026-11-20")]),
    schedule("Celular", [installment(1, "2026-11-24", "PENDIENTE", "17590.76")]),
    schedule("Libros", [installment(1, "2026-11-24", "EN_REVISION", "300.00")]),
    schedule("Zapatos", [installment(1, "2026-11-24", "PENDIENTE", "17590.76")]),
    schedule("Reloj", [installment(1, "2026-11-30")]),
  ]));
  const summary = createDaySummary("2026-11-24", byDate, today);
  assert.equal(summary.title, "4 cuotas el 24 de noviembre");
  assert.deepEqual(summary.entries.map((entry) => entry.label), ["Celular", "Zapatos", "Libros", "Mascota"]);
  assert.equal(summary.totalLabel, "Total Bs. 35.181,52");
  assert.equal(summary.primaryAction.label, "Pagar cuota");
});

test("CA3: día sin cuotas y día con todo pagado", () => {
  const byDate = groupByDate(entriesOf([
    schedule("A", [installment(1, "2026-11-05", "PAGADA", "1.00", null)]),
    schedule("B", [installment(1, "2026-11-05", "PAGADA", "1.00", "2026-11-04")]),
  ]));
  const empty = createDaySummary("2026-11-03", byDate, today);
  assert.equal(empty.title, "Cuotas del 3 de noviembre");
  assert.deepEqual(empty.entries, []);
  assert.equal(empty.primaryAction, null);

  const paid = createDaySummary("2026-11-05", byDate, today);
  assert.equal(paid.totalLabel, null);
  assert.equal(paid.entries[0].dueLabel, "Pagada");
});

test("textos de vencimiento: hoy, mañana, hace días", () => {
  const byDate = groupByDate(entriesOf([
    schedule("Hoy", [installment(1, "2026-11-01")]),
    schedule("Mañana", [installment(1, "2026-11-02")]),
    schedule("Ayer", [installment(1, "2026-10-31", "VENCIDA")]),
    schedule("Antes", [installment(1, "2026-10-20", "VENCIDA")]),
  ]));
  const label = (date) => createDaySummary(date, byDate, today).entries[0].dueLabel;
  assert.equal(label("2026-11-01"), "Vence hoy");
  assert.equal(label("2026-11-02"), "Vence en 1 día");
  assert.equal(label("2026-10-31"), "Venció hace 1 día");
  assert.equal(label("2026-10-20"), "Venció hace 12 días");
});

test("años del selector y nombre accesible del día", () => {
  const entries = entriesOf([schedule("A", [installment(1, "2025-12-01"), installment(2, "2028-01-01")])]);
  assert.deepEqual(selectableYears(entries, today), [2025, 2026, 2027, 2028]);
  assert.deepEqual(selectableYears([], today), [2026]);

  const month = buildMonth({ year: 2025, month: 12 }, groupByDate(entries), today).flat();
  // Una PENDIENTE ya pasada se ve vencida (H-4).
  assert.equal(dayAccessibleName(month.find((cell) => cell.date === "2025-12-01")), "1 de diciembre, 1 cuota, vencida");
  assert.equal(dayAccessibleName(month.find((cell) => cell.date === "2025-12-02")), "2 de diciembre");

  const nov = buildMonth({ year: 2026, month: 11 }, new Map(), today).flat();
  assert.equal(dayAccessibleName(nov.find((cell) => cell.date === today)), "1 de noviembre, hoy");
});

test("una PENDIENTE ya pasada (Core aún no la marcó) se ve vencida y no es la próxima", () => {
  const atrasada = schedule("Atrasada", [installment(1, "2026-10-31"), installment(2, "2026-11-30")]);
  const morosa = schedule("Morosa", [installment(1, "2026-10-30")], "VENCIDO_CON_MORA");
  const entries = entriesOf([atrasada, morosa]);
  assert.deepEqual(entries.map((entry) => entry.status), ["overdue", "next", "late"]);
  assert.equal(getInitialDate(entries, today), "2026-11-30");
  // La de hoy sí es la próxima.
  assert.equal(entriesOf([schedule("Hoy", [installment(1, today)])])[0].status, "next");
});
