import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

import { consumptionDetail, expect, installmentsOverview, paymentData, test } from "../support/app";

const clinicaId = "01a0cb0e-8dcf-70d3-a1cf-bd74d4efaeb3";
const mercadoId = "01a0cb15-9730-7ab0-beef-046eda7fdd7d";
const evidence = path.join(__dirname, "../../evidencia/IMOV-605");

/** "Hoy" fijo en Caracas para que los textos de vencimiento no dependan del día en que corre la prueba. */
async function at(page: Page, date = "2026-10-01") {
  await page.clock.setFixedTime(new Date(`${date}T12:00:00-04:00`));
}

async function capture(page: Page, name: string) {
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: path.join(evidence, `${name}.png`), fullPage: true });
}

/** CA3: la sección del día seleccionado ("2 cuotas el 7 de octubre", "Cuota del…", "Cuotas del…"). */
const dayCards = (page: Page) => page.getByRole("region", { name: /^(\d+ cuotas el|Cuotas? del) / }).getByRole("listitem");
const calendar = (page: Page) => page.getByRole("region", { name: /Calendario de cuotas/ });

test.describe("SPEC-10 · Mis Cuotas en calendario (IMOV-605)", () => {
  test("la pestaña Cuotas abre el calendario con el día de la próxima seleccionado", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", { body: installmentsOverview() });

    await page.goto("/home");
    await page.getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: "Cuotas" })
      .click();

    await expect(page).toHaveURL(/\/installments$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mis cuotas" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "2 cuotas el 7 de octubre" })).toBeVisible();
    await expect(page.getByText("Total Bs. 59.635,68")).toBeVisible();

    const cards = dayCards(page);
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText("Clínica · Cuota 1 de 3");
    await expect(cards.nth(0)).toContainText("Bs. 34.372,09");
    await expect(cards.nth(0)).toContainText("Próxima");
    await expect(cards.nth(0)).toContainText("Vence en 6 días");
    await expect(cards.nth(1)).toContainText("Mercado · Cuota 1 de 1");

    await expect(calendar(page).getByRole("button", { name: "Octubre 2026" })).toBeVisible();
    await expect(calendar(page).getByRole("button", { name: "7 de octubre, 2 cuotas, próxima" }))
      .toHaveAttribute("aria-pressed", "true");
    await expect(calendar(page).getByRole("button", { name: "22 de octubre, 1 cuota, pendiente" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Pagar cuota" })).toHaveAttribute(
      "href",
      `/installments/${clinicaId}/payment?option=PROXIMA&from=list`,
    );
    await expect(page.getByRole("link", { name: "Ver instrucciones de pago" })).toHaveAttribute("href", `/installments/${clinicaId}`);
    await capture(page, "01-calendario-proxima");
  });

  test("B-1: pagar la cuota 1 no esconde las demás: cada cuota en su día y la pagada en verde", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", {
      body: installmentsOverview(({ financiamientos }) => {
        const cuota = financiamientos.financiamientos[0].cuotas as Array<Record<string, unknown>>;
        cuota[0].estado = "PAGADA";
        cuota[0].pagadaEl = "2026-10-05";
      }),
    });

    await page.goto("/installments");
    await expect(page.getByRole("heading", { level: 2, name: "2 cuotas el 7 de octubre" })).toBeVisible();
    await expect(dayCards(page).nth(0)).toContainText("Mercado · Cuota 1 de 1");
    await expect(dayCards(page).nth(1)).toContainText("Clínica · Cuota 1 de 3");
    await expect(dayCards(page).nth(1)).toContainText("Pagada el 5 oct");
    // El total suma solo lo que falta por pagar.
    await expect(page.getByText("Total Bs. 25.263,59")).toBeVisible();
    await capture(page, "02-b1-pagada-visible");

    await calendar(page).getByRole("button", { name: "22 de octubre, 1 cuota, pendiente" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Cuota del 22 de octubre" })).toBeVisible();
    await expect(dayCards(page).nth(0)).toContainText("Clínica · Cuota 2 de 3");
    await expect(page.getByRole("link", { name: "Adelantar cuota" })).toBeVisible();

    await calendar(page).getByRole("button", { name: "Mes siguiente" }).click();
    await calendar(page).getByRole("button", { name: "6 de noviembre, 1 cuota, pendiente" }).click();
    await expect(dayCards(page).nth(0)).toContainText("Clínica · Cuota 3 de 3");
  });

  test("cambia de mes con las flechas y con el selector; día sin cuotas", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", { body: installmentsOverview() });

    await page.goto("/installments");
    await calendar(page).getByRole("button", { name: "Mes anterior" }).click();
    await expect(calendar(page).getByRole("button", { name: "Septiembre 2026" })).toBeVisible();
    await calendar(page).getByRole("button", { name: "Mes siguiente" }).click();
    await calendar(page).getByRole("button", { name: "Mes siguiente" }).click();
    await expect(calendar(page).getByRole("button", { name: "Noviembre 2026" })).toBeVisible();

    await calendar(page).getByRole("button", { name: "Noviembre 2026" }).click();
    const picker = page.getByRole("dialog");
    await expect(picker).toBeVisible();
    await capture(page, "03-selector-mes");
    await picker.getByRole("button", { name: "Octubre 2026" }).click();
    await expect(picker).toHaveCount(0);
    await expect(calendar(page).getByRole("button", { name: "Octubre 2026" })).toBeVisible();

    await calendar(page).getByRole("button", { name: "3 de octubre", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Cuotas del 3 de octubre" })).toBeVisible();
    await expect(page.getByText("No tienes cuotas para este día")).toBeVisible();
    await expect(page.getByRole("link", { name: /Pagar cuota|Adelantar cuota|Ver instrucciones/ })).toHaveCount(0);
    await capture(page, "04-dia-sin-cuotas");
  });

  test("las flechas cruzan de diciembre a enero y se frenan en el último año con cuotas", async ({ page, bff }) => {
    await at(page, "2026-12-15");
    await bff.respond("**/api/installments", {
      body: installmentsOverview(({ financiamientos }) => {
        const cuotas = financiamientos.financiamientos[0].cuotas as Array<Record<string, unknown>>;
        cuotas[0].vencimiento = "2026-12-20";
        cuotas[1].vencimiento = "2027-01-05";
        cuotas[2].vencimiento = "2027-02-05";
        (financiamientos.financiamientos[1].cuotas as Array<Record<string, unknown>>)[0].vencimiento = "2026-12-21";
      }),
    });

    await page.goto("/installments");
    await expect(calendar(page).getByRole("button", { name: "Diciembre 2026" })).toBeVisible();
    await calendar(page).getByRole("button", { name: "Mes siguiente" }).click();
    await expect(calendar(page).getByRole("button", { name: "Enero 2027" })).toBeVisible();
    await calendar(page).getByRole("button", { name: "5 de enero, 1 cuota, pendiente" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Cuota del 5 de enero" })).toBeVisible();

    // El selector va de 2026 a 2027: en diciembre de 2027 ya no se avanza.
    await calendar(page).getByRole("button", { name: "Enero 2027" }).click();
    await page.getByRole("dialog", { name: "Elegir mes, 2027" }).getByRole("button", { name: "Diciembre 2027" }).click();
    await expect(calendar(page).getByRole("button", { name: "Mes siguiente" })).toBeDisabled();
  });

  test("a las 23:30 de Caracas (ya mañana en UTC) hoy sigue siendo el día de Caracas", async ({ page, bff }) => {
    await page.clock.setFixedTime(new Date("2026-10-01T23:30:00-04:00"));
    await bff.respond("**/api/installments", { body: installmentsOverview() });

    await page.goto("/installments");
    await expect(calendar(page).getByRole("button", { name: "1 de octubre, hoy" })).toBeVisible();
    await expect(dayCards(page).nth(0)).toContainText("Vence en 6 días");
  });

  test("más de 3 cuotas en un día: tres puntos y +, y el total de todas", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", {
      body: installmentsOverview(({ financiamientos }) => {
        const [, mercado] = financiamientos.financiamientos;
        const copies = ["Farmacia", "Zapatos", "Libros"].map((label, index) => ({
          ...mercado,
          consumoId: `01a0cb15-cc58-7bf8-aa31-8699eccb00f${index}`,
          etiqueta: label,
          cuotas: (mercado.cuotas as Array<Record<string, unknown>>).map((cuota) => ({
            ...cuota,
            cuotaId: `01a0cb16-cc58-7bf8-aa31-8699eccb00f${index}`,
          })),
        }));
        financiamientos.financiamientos.push(...copies);
      }),
    });

    await page.goto("/installments");
    await expect(page.getByRole("heading", { level: 2, name: "5 cuotas el 7 de octubre" })).toBeVisible();
    await expect(dayCards(page)).toHaveCount(5);
    await expect(calendar(page).getByRole("button", { name: "7 de octubre, 5 cuotas, próxima" })).toContainText("+");
    await capture(page, "05-varias-compras-mismo-dia");
  });

  test("tocar una cuota abre el pago y volver no vuelve a pedir las cuotas", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", { body: installmentsOverview() });
    await bff.respond(`**/api/installments/${clinicaId}`, { body: consumptionDetail() });
    await bff.respond(`**/api/installments/${clinicaId}/payment-data`, { body: paymentData() });

    await page.goto("/installments");
    await page.getByRole("link", { name: /^Pagar Clínica, Cuota 1 de 3/ }).click();
    await expect(page).toHaveURL(`/installments/${clinicaId}/payment?option=PROXIMA&from=list`);
    await expect(page.getByRole("heading", { level: 1, name: "Instrucciones de pago" })).toBeVisible();

    await page.getByRole("link", { name: "Volver a mis cuotas" }).click();
    await expect(page).toHaveURL(/\/installments$/);
    await expect(dayCards(page)).toHaveCount(2);
    expect(bff.calls("/api/installments")).toBe(1);
  });

  test("Ver instrucciones de pago lleva al detalle de la compra", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", { body: installmentsOverview() });
    await bff.respond(`**/api/installments/${clinicaId}`, { body: consumptionDetail() });

    await page.goto("/installments");
    await page.getByRole("link", { name: "Ver instrucciones de pago" }).click();
    await expect(page).toHaveURL(`/installments/${clinicaId}`);
  });

  test("vencida y en mora en rojo; con un pago en revisión la compra no se puede pagar", async ({ page, bff }) => {
    await at(page, "2026-10-10");
    await bff.respond("**/api/installments", {
      body: installmentsOverview(({ financiamientos }) => {
        const [clinica, mercado] = financiamientos.financiamientos as Array<Record<string, unknown> & { cuotas: Array<Record<string, unknown>> }>;
        clinica.estado = "VENCIDO_CON_MORA";
        clinica.cuotas[0].estado = "VENCIDA";
        mercado.cuotas[0].estado = "EN_REVISION";
      }),
    });

    await page.goto("/installments");
    // D-6: abre en el día de la próxima (la cuota 2 de Clínica); la vencida se ve en rojo en el calendario.
    await expect(page.getByRole("heading", { level: 2, name: "Cuota del 22 de octubre" })).toBeVisible();
    await calendar(page).getByRole("button", { name: "7 de octubre, 2 cuotas, en mora" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "2 cuotas el 7 de octubre" })).toBeVisible();
    await expect(dayCards(page).nth(0)).toContainText("En mora");
    await expect(dayCards(page).nth(0)).toContainText("Venció hace 3 días");
    await expect(dayCards(page).nth(1)).toContainText("En revisión");
    await expect(dayCards(page).nth(1).getByRole("link")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Pagar cuota" })).toHaveAttribute(
      "href",
      `/installments/${clinicaId}/payment?option=TODAS&from=list`,
    );
    await expect(page.getByText("Total Bs. 34.372,09")).toBeVisible();
    await expect(page.getByRole("list", { name: "Leyenda del calendario" })).toContainText("Vencida");
    await expect(page.getByRole("list", { name: "Leyenda del calendario" })).toContainText("En revisión");
    await capture(page, "06-mora-y-revision");
  });

  test("con todo pagado selecciona hoy y no ofrece pagar", async ({ page, bff }) => {
    await at(page, "2026-11-26");
    await bff.respond("**/api/installments", {
      body: installmentsOverview(({ financiamientos }) => {
        for (const financing of financiamientos.financiamientos as Array<Record<string, unknown> & { cuotas: Array<Record<string, unknown>> }>) {
          financing.estado = "PAGADO";
          for (const cuota of financing.cuotas) {
            cuota.estado = "PAGADA";
            cuota.pagadaEl = cuota.vencimiento;
          }
        }
      }),
    });

    await page.goto("/installments");
    await expect(page.getByRole("heading", { level: 2, name: "Cuotas del 26 de noviembre" })).toBeVisible();
    await expect(calendar(page).getByRole("button", { name: "Noviembre 2026" })).toBeVisible();
    await expect(calendar(page).getByRole("button", { name: "6 de noviembre, 1 cuota, pagada" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Pagar cuota|Adelantar cuota|Ver instrucciones/ })).toHaveCount(0);
    await capture(page, "07-todo-pagado");
  });

  test("en el marketplace las instrucciones van al detalle del marketplace", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", { body: installmentsOverview() });

    await page.goto("/marketplace/cuotas");
    await expect(page.getByRole("heading", { level: 2, name: "2 cuotas el 7 de octubre" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver instrucciones de pago" })).toHaveAttribute(
      "href",
      `/marketplace/cuotas/${clinicaId}`,
    );
    await expect(page.getByRole("link", { name: /^Pagar Mercado/ })).toHaveAttribute(
      "href",
      `/installments/${mercadoId}/payment?option=PROXIMA&from=list`,
    );
    await capture(page, "08-marketplace");
  });

  test("funciona a 360 px sin scroll horizontal", async ({ page, bff }) => {
    await at(page);
    await bff.respond("**/api/installments", { body: installmentsOverview() });
    await page.setViewportSize({ width: 360, height: 740 });

    await page.goto("/installments");
    await expect(dayCards(page)).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test("sin compras financiadas muestra que está al día", async ({ page, bff }) => {
    await bff.respond("**/api/installments", { body: { schedules: [] } });

    await page.goto("/installments");
    await expect(page.getByRole("heading", { name: "Estás al día" })).toBeVisible();
    await expect(page.getByText("No tienes cuotas pendientes por pagar.")).toBeVisible();

    await page.getByRole("link", { name: "Volver al inicio" }).click();
    await expect(page).toHaveURL(/\/home$/);
  });

  test("si falla la carga (5xx) permite reintentar", async ({ page, bff }) => {
    await at(page);
    let fail = true;
    await bff.respond("**/api/installments", () => (
      fail
        ? { status: 503, body: { error: "service_unavailable" } }
        : { body: installmentsOverview() }
    ));

    await page.goto("/installments");
    await expect(page.getByRole("heading", { name: "No pudimos cargar tus cuotas" })).toBeVisible();

    fail = false;
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(dayCards(page)).toHaveCount(2);
  });

  test("una respuesta sin cronogramas se trata como formato inesperado", async ({ page, bff }) => {
    // El contrato viejo (antes de SPEC-10) ya no sirve.
    await bff.respond("**/api/installments", { body: { consumptions: [] } });

    await page.goto("/installments");
    await expect(page.getByRole("heading", { name: "No pudimos cargar tus cuotas" })).toBeVisible();
    await expect(calendar(page)).toHaveCount(0);
  });
});
