import { expect, test } from "../support/app";

/** Core D-17 y D-18: "Descargar PDF" en el aviso de términos y "Ver términos" en el paso de firma del marketplace. */
const VERSION_ID = "0b6f8e0e-5a3c-4c1e-9f7a-1d2e3f4a5b6c";
const TEXT = "TÉRMINOS Y CONDICIONES\nARTÍCULO 1. OBJETO\nTexto vigente de Core.";
const FILE = "terminos-y-condiciones-01-12-2026.pdf";

async function servePdf(page: import("@playwright/test").Page) {
  await page.route("**/api/terms/public/pdf", (route) => route.fulfill({
    status: 200,
    body: Buffer.from("%PDF-1.4 prueba"),
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${FILE}"` },
  }));
}

test("el aviso de términos pendientes permite descargar el PDF", async ({ page, bff }) => {
  await bff.respond("**/api/terms/status", { body: { pending: true } });
  await bff.respond("**/api/terms/current", { body: { versionId: VERSION_ID, version: "01/12/2026", text: TEXT } });
  await servePdf(page);
  await page.goto("/home");

  const gate = page.getByRole("dialog", { name: "Actualizamos nuestros términos y condiciones" });
  await expect(gate.getByText("Versión 01/12/2026")).toBeVisible();
  const download = page.waitForEvent("download");
  await gate.getByRole("button", { name: "Descargar PDF" }).click();
  expect((await download).suggestedFilename()).toBe(FILE);
  await expect(gate).toBeVisible();
});

test("en el paso de firma, Ver términos abre el texto de Core con Descargar PDF", async ({ page, bff }) => {
  const productId = "01919b3e-7c2a-7d10-9f3e-2b6c8a4d5e71";
  const purchaseId = "01919b3e-7c2a-7d10-9f3e-2b6c8a4d5e72";
  const waiting = {
    id: purchaseId, estado: "CONFIRMADA", etapa: "ESPERANDO_FIRMAS", consumoId: null,
    producto: { id: productId, version: 1, nombre: "Panel solar 550W" }, precio: "400.00", inicialPorcentaje: "20",
    inicial: "80.00", pagoInicial: { usdt: "90.00", bs: "21038.35" }, aFinanciar: "320.00", cuotas: 6,
    creadaEn: "2026-10-22T14:00:00Z", confirmadaEn: "2026-10-22T14:05:00Z",
  };
  await bff.respond(`**/api/marketplace/catalogo/${productId}`, {
    body: { id: productId, nombre: "Panel solar 550W", precio: { usdt: "400.00" }, imagenes: [] },
  });
  await bff.respond(`**/api/marketplace/catalogo/${productId}/planes**`, { body: {} });
  await bff.respond("**/api/marketplace/marketplace/horario", { body: { abierto: true } });
  await bff.respond("**/api/marketplace/marketplace/cupo", { body: { estado: "ABIERTA", disponible: { usdt: "500.00" } } });
  await bff.respond("**/api/marketplace/compras", { body: [waiting] });
  await bff.respond(`**/api/marketplace/compras/${purchaseId}`, { body: waiting });
  await bff.respond("**/api/installments/banks", { body: [{ code: "0171", name: "Banesco" }] });
  await page.route("**/api/terms/public", (route) => route.fulfill({ json: { versionId: VERSION_ID, version: "01/12/2026", text: TEXT } }));
  await servePdf(page);

  await page.goto(`/marketplace/${productId}?compraId=${purchaseId}`);
  await page.getByRole("button", { name: "Revisar y firmar contrato" }).click();
  await page.getByRole("button", { name: "Ver términos" }).click();

  const dialog = page.getByRole("dialog", { name: "Términos y condiciones" });
  await expect(dialog.getByText("Versión 01/12/2026")).toBeVisible();
  await expect(dialog.getByText("ARTÍCULO 1. OBJETO")).toBeVisible();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Descargar PDF" }).click();
  expect((await download).suggestedFilename()).toBe(FILE);
  await dialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByLabel("Acepto los términos y condiciones de esta compra.")).toBeVisible();
});
