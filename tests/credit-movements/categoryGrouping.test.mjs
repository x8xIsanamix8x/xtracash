import assert from "node:assert/strict";
import test from "node:test";

import { groupLoadedMovementsByCategory } from "../../src/features/credit-movements/categoryGrouping.ts";

const movement = (id, icon, amountBs, status = "APROBADO", type = "CONSUMO", occurredAt = "2026-12-10T12:00:00Z") => ({
  id, icon, amountBs, status, type, occurredAt,
});
const resolve = (icon) => ({ house: { key: "house", name: "Hogar" }, card: { key: "card", name: "Tecnología" } })[icon] ?? null;

test("agrupa por código, ordena secciones y fechas y excluye rechazados del total visible", () => {
  const groups = groupLoadedMovementsByCategory([
    movement("1", "card", "1.25", "APROBADO", "CONSUMO", "2026-12-09T12:00:00Z"),
    movement("2", "house", "3.00"),
    movement("3", "card", "2.50", "RECHAZADO"),
    movement("4", null, "4.00"),
    movement("5", null, "5.00", "APROBADO", "REPORTE_PAGO"),
  ], resolve);

  assert.deepEqual(groups.map(({ name }) => name), ["Hogar", "Tecnología", "Sin categoría", "Pagos reportados"]);
  assert.equal(groups[1].count, 2);
  assert.equal(groups[1].visibleTotalBs, "1.25");
  assert.deepEqual(groups[1].movements.map(({ id }) => id), ["3", "1"]);
});

test("suma importes decimales sin precisión flotante", () => {
  const category = "house";
  const [group] = groupLoadedMovementsByCategory([
    movement("1", category, "0.10"),
    movement("2", category, "0.20"),
  ], resolve);
  assert.equal(group.visibleTotalBs, "0.30");
});
