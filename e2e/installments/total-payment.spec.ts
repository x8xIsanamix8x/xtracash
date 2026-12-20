import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, installmentsOverview, test } from "../support/app";
import type { BffMock, Page } from "../support/app";

const lineaId = "5bd51eed-aae7-4b11-bf07-e12894ae655f";
const pageUrl = `/installments/total-payment?lineaId=${lineaId}`;
const quotePath = "/api/installments/total-payment";
const otpPath = "/api/installments/total-payment/otp";
const c2pPath = "/api/installments/total-payment/c2p";
const reportPath = "/api/installments/total-payment/reporte";
const evidence = path.join(__dirname, "../../evidencia/pago-total");

const quote = {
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

const banks = [
  { code: "0102", name: "Banco de Venezuela" },
  { code: "0105", name: "Mercantil" },
  { code: "0134", name: "Banesco" },
  { code: "0171", name: "Banco Activo" },
];

async function capture(page: Page, name: string) {
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: path.join(evidence, `${name}.png`), fullPage: true });
}

async function openTotalPayment(page: Page, bff: BffMock, body: unknown = quote) {
  await page.clock.setFixedTime(new Date("2026-12-19T12:00:00-04:00"));
  await bff.respond(`**${quotePath}?*`, { body });
  await bff.respond("**/api/installments/banks", { body: banks });
  await page.goto(pageUrl);
  await expect(page.getByRole("heading", { level: 1, name: "Pagar deuda total" })).toBeVisible();
}

async function fillPayer(page: Page) {
  await page.getByRole("combobox", { name: /Banco desde el que/ }).click();
  await page.getByRole("option", { name: "Banesco (0134)" }).click();
  await page.getByRole("textbox", { name: /Teléfono/ }).fill("04141122556");
}

test.describe("Pago total de la deuda", () => {
  test("paga por C2P con OTP y muestra la deuda saldada", async ({ page, bff }) => {
    await bff.respond(`**${otpPath}`, { body: { requested: true, otp: null } });
    await bff.respond(`**${c2pPath}`, {
      status: 201,
      body: {
        reporte: { reportCode: "IMPULSA-00000100", status: "APROBADO" },
        deudaRestante: { bs: "0.00", usd: "0.00" },
      },
    });
    await openTotalPayment(page, bff);
    await expect(page.getByText("Bs. 9.363,52").first()).toBeVisible();
    await capture(page, "01-formulario");

    await fillPayer(page);
    await page.getByRole("button", { name: "Solicitar código" }).click();
    await page.getByRole("textbox", { name: /Código OTP/ }).fill("123456");
    await capture(page, "02-otp");
    await page.getByRole("button", { name: /^Pagar Bs\. 9\.363,52$/ }).click();

    await expect(page.getByRole("heading", { name: "¡Deuda saldada!" })).toBeVisible();
    await capture(page, "03-aprobado");

    expect(bff.sentBodies(otpPath)).toEqual([
      { lineaId, amount: "9363.52", senderBank: "0134", senderPhone: "04141122556" },
    ]);
    expect(bff.sentBodies(c2pPath)).toEqual([
      { lineaId, amount: "9363.52", senderBank: "0134", senderPhone: "04141122556", otp: "123456" },
    ]);
  });

  test("reporta un Pago Móvil y queda en revisión", async ({ page, bff }) => {
    await bff.respond(`**${reportPath}`, {
      status: 201,
      body: { reporte: { reportCode: "IMPULSA-00000101", status: "PENDIENTE" } },
    });
    await openTotalPayment(page, bff);

    await page.getByRole("radio", { name: /Ya hice un Pago Móvil/ }).check();
    await expect(page.getByText("Banco Activo (0171)")).toBeVisible();
    await fillPayer(page);
    await page.getByRole("combobox", { name: "Tipo" }).click();
    await page.getByRole("option", { name: "E", exact: true }).click();
    await page.getByRole("textbox", { name: /Documento del pagador/ }).fill("84.123.456");
    await page.getByRole("textbox", { name: /Referencia/ }).fill("00123456");
    await capture(page, "04-pago-movil");
    await page.getByRole("button", { name: "Reportar pago total" }).click();

    await expect(page.getByRole("heading", { name: "¡Pago reportado!" })).toBeVisible();
    expect(bff.sentBodies(reportPath)).toEqual([
      {
        lineaId,
        amount: "9363.52",
        bankCode: "0134",
        senderPhone: "04141122556",
        paymentDate: "2026-12-19",
        bankReference: "00123456",
        payerDocument: "E84123456",
      },
    ]);
  });

  test("si el cobro no responde, conserva la clave y repite con la misma", async ({ page, bff }) => {
    let attempts = 0;
    await bff.respond(`**${otpPath}`, { body: { requested: true } });
    await bff.respond(`**${c2pPath}`, () => {
      attempts += 1;
      return attempts === 1
        ? { status: 503, body: { error: "service_unavailable" } }
        : { status: 201, body: { reporte: { status: "APROBADO" }, deudaRestante: { bs: "0.00", usd: "0.00" } } };
    });
    const keys: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === c2pPath) keys.push(request.headers()["idempotency-key"] ?? "");
    });
    await openTotalPayment(page, bff);
    await fillPayer(page);
    await page.getByRole("button", { name: "Solicitar código" }).click();
    await page.getByRole("textbox", { name: /Código OTP/ }).fill("123456");
    await page.getByRole("button", { name: /^Pagar / }).click();

    await expect(page.getByRole("heading", { name: "Estamos verificando tu pago" })).toBeVisible();
    await capture(page, "05-incierto");
    await page.getByRole("button", { name: "Consultar deuda" }).click();
    await page.getByRole("button", { name: /^Pagar / }).click();

    await expect(page.getByRole("heading", { name: "¡Deuda saldada!" })).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  test("con un reporte pendiente no deja pagar otra vez", async ({ page, bff }) => {
    await openTotalPayment(page, bff, { ...quote, tieneReportePendiente: true });
    await expect(page.getByRole("heading", { name: "Pago en revisión" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Solicitar código" })).toHaveCount(0);
  });

  test.describe("tarjeta en Mis Cuotas", () => {
    async function openList(page: Page, bff: BffMock, body: unknown) {
      await page.clock.setFixedTime(new Date("2026-10-01T12:00:00-04:00"));
      await bff.respond("**/api/installments?*", { body: installmentsOverview() });
      await bff.respond(`**${quotePath}?*`, { body });
      await page.goto(`/installments?lineaId=${lineaId}`);
    }

    test("con deuda invita a saldarla y lleva al pago total", async ({ page, bff }) => {
      await openList(page, bff, quote);
      const card = page.getByRole("region", { name: "Salda toda tu deuda" });
      await expect(card).toContainText("Paga de una sola vez tus 2 consumos pendientes");
      await expect(card).toContainText("Bs. 9.363,52");
      await card.scrollIntoViewIfNeeded();
      await capture(page, "06-tarjeta-con-deuda");
      await expect(card.getByRole("link", { name: "Pagar deuda total" }))
        .toHaveAttribute("href", `/installments/total-payment?lineaId=${lineaId}`);
    });

    test("con un pago en revisión solo informa el estado", async ({ page, bff }) => {
      await openList(page, bff, { ...quote, tieneReportePendiente: true });
      const card = page.getByRole("region", { name: "Pago de deuda total" });
      await expect(card).toContainText("En revisión");
      await card.scrollIntoViewIfNeeded();
      await capture(page, "07-tarjeta-en-revision");
      await expect(page.getByText("¿Quieres saldar toda tu deuda?")).toHaveCount(0);
      await expect(card.getByRole("link")).toHaveCount(0);
    });
  });
});
