import { expect, test, type Page } from "@playwright/test";

/**
 * Registro y activación muestran los términos vigentes que entrega Core (spec 020, D-09) por el BFF público
 * `/api/terms/public`. Se simula esa ruta: carga, texto con formato, error con Reintentar, sin términos y formato
 * inválido. Nunca se muestra un texto guardado en la app.
 */
const PUBLIC_TERMS = "**/api/terms/public";
const TERMS = {
  versionId: "01a1f70d-b57c-7fec-92c4-54a801bdfe99",
  version: "01/12/2026 (2)",
  text: "TÉRMINOS Y CONDICIONES\nMÓDULO I\nARTÍCULO 1. OBJETO\nDeclaro y garantizo que los fondos provienen de actividades lícitas.",
};
const ERROR_MESSAGE = "No pudimos cargar los términos. Revisa tu conexión e inténtalo de nuevo.";
// Datos inventados: no son de ninguna persona real.
const PASSWORD = ["Prueba", "2026", "!x"].join("");

async function openRegistrationTerms(page: Page) {
  await page.goto("/register");
  await page.getByRole("combobox", { name: "Nacionalidad" }).click();
  await page.getByRole("option", { name: "Venezolano" }).click();
  await page.getByRole("textbox", { name: "Número de cédula" }).fill("23456789");
  await page.getByRole("textbox", { name: "Nombres" }).fill("Ana");
  await page.getByRole("textbox", { name: "Apellidos" }).fill("Prueba");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("combobox", { name: "Código" }).click();
  await page.getByRole("option", { name: "0412" }).click();
  await page.getByRole("textbox", { name: "Número" }).fill("1234567");
  await page.getByRole("textbox", { name: "Correo electrónico" }).fill("ana.prueba@example.test");
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="passwordConfirmation"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "términos y condiciones" }).click();
  return page.getByRole("dialog", { name: "Términos y condiciones" });
}

test.describe("Registro · términos del backend", () => {
  test("muestra la versión y el texto de Core con su formato, y lo describe en el diálogo", async ({ page }) => {
    let release!: () => void;
    const answered = new Promise<void>((resolve) => { release = resolve; });
    await page.route(PUBLIC_TERMS, async (route) => {
      await answered;
      await route.fulfill({ json: TERMS });
    });
    const dialog = await openRegistrationTerms(page);

    await expect(dialog.getByRole("status")).toContainText("Cargando los términos…");
    release();
    await expect(dialog.getByText("Versión 01/12/2026 (2)")).toBeVisible();
    await expect(dialog.getByText("ARTÍCULO 1. OBJETO")).toBeVisible();
    await expect(dialog.getByText(/Declaro y garantizo que los fondos/)).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-describedby", "registration-terms-description");
    await expect(page.locator("#registration-terms-description")).toContainText("Versión 01/12/2026 (2)");
  });

  test("si Core no responde, avisa y Reintentar vuelve a pedirlos", async ({ page }) => {
    // Falla hasta que se toca Reintentar (en desarrollo React puede montar el efecto dos veces).
    let failing = true;
    let retried = false;
    await page.route(PUBLIC_TERMS, (route) => {
      if (!failing) retried = true;
      return failing
        ? route.fulfill({ status: 503, json: { error: "unavailable" } })
        : route.fulfill({ json: TERMS });
    });
    const dialog = await openRegistrationTerms(page);

    await expect(dialog.getByRole("alert")).toContainText(ERROR_MESSAGE);
    await expect(page.locator("#registration-terms-description")).toContainText(ERROR_MESSAGE);
    failing = false;
    await dialog.getByRole("button", { name: "Reintentar" }).click();
    await expect(dialog.getByText("Versión 01/12/2026 (2)")).toBeVisible();
    expect(retried).toBe(true);
  });

  for (const [caso, respuesta] of [
    ["sin términos publicados (404)", { status: 404, json: { error: "no_terms" } }],
    ["formato inválido (502)", { status: 502, json: { error: "unavailable" } }],
    ["sin red", null],
  ] as const) {
    test(`${caso}: avisa y no muestra ningún texto guardado`, async ({ page }) => {
      await page.route(PUBLIC_TERMS, (route) => (respuesta ? route.fulfill(respuesta) : route.abort("failed")));
      const dialog = await openRegistrationTerms(page);

      await expect(dialog.getByRole("alert")).toContainText(ERROR_MESSAGE);
      await expect(dialog.getByRole("button", { name: "Reintentar" })).toBeVisible();
      await expect(dialog.getByText(/ARTÍCULO|MÓDULO|Versión/)).toHaveCount(0);
    });
  }
});

test.describe("Activación · términos del backend", () => {
  async function openActivationTerms(page: Page) {
    await page.route("**/api/auth/preloaded-activation/validate", (route) => route.fulfill({
      json: {
        cedula: "12345678",
        correo: "invitado@example.test",
        nombre: "Ana",
        apellido: "Prueba",
        telefono: "04141234567",
        estado: "VALIDADA",
        correoActivacion: null,
      },
    }));
    await page.goto("/activate");
    await page.getByRole("textbox", { name: "Cédula de identidad" }).fill("12345678");
    await page.getByRole("textbox", { name: "Correo de la invitación" }).fill("invitado@example.test");
    await page.getByRole("button", { name: "Validar invitación" }).click();
    await page.getByRole("button", { name: "Leer términos y condiciones" }).click();
    return page.getByRole("dialog");
  }

  test("muestra los términos de Core y, si fallan, Reintentar los trae", async ({ page }) => {
    let failing = true;
    await page.route(PUBLIC_TERMS, (route) => (failing ? route.abort("failed") : route.fulfill({ json: TERMS })));
    const dialog = await openActivationTerms(page);

    await expect(dialog.getByRole("alert")).toContainText(ERROR_MESSAGE);
    failing = false;
    await dialog.getByRole("button", { name: "Reintentar" }).click();
    await expect(dialog.getByText("Versión 01/12/2026 (2)")).toBeVisible();
    await expect(dialog.getByText("ARTÍCULO 1. OBJETO")).toBeVisible();
  });
});

test.describe("Registro · descargar los términos en PDF (core D-17)", () => {
  test("Descargar PDF baja el archivo de Core con su nombre; si falla, avisa sin cerrar", async ({ page }) => {
    await page.route(PUBLIC_TERMS, (route) => route.fulfill({ json: TERMS }));
    let failing = false;
    await page.route("**/api/terms/public/pdf", (route) => (failing
      ? route.fulfill({ status: 503, json: { error: "service_unavailable" } })
      : route.fulfill({
        status: 200,
        body: Buffer.from("%PDF-1.4 prueba"),
        headers: {
          "content-type": "application/pdf",
          "content-disposition": 'attachment; filename="terminos-y-condiciones-01-12-2026-2.pdf"',
        },
      })));
    const dialog = await openRegistrationTerms(page);
    await expect(dialog.getByText("Versión 01/12/2026 (2)")).toBeVisible();

    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Descargar PDF" }).click();
    expect((await download).suggestedFilename()).toBe("terminos-y-condiciones-01-12-2026-2.pdf");

    failing = true;
    await dialog.getByRole("button", { name: "Descargar PDF" }).click();
    await expect(dialog.getByRole("alert")).toContainText("No pudimos descargar el PDF. Inténtalo de nuevo.");
    await expect(dialog.getByText("ARTÍCULO 1. OBJETO")).toBeVisible();
  });
});

test.describe("Registro · errores al descargar el PDF", () => {
  for (const [caso, responder] of [
    ["sin red", (route: import("@playwright/test").Route) => route.abort("failed")],
    ["respuesta que no es PDF", (route: import("@playwright/test").Route) => route.fulfill({ status: 200, json: { versionId: "x" } })],
    ["PDF vacío", (route: import("@playwright/test").Route) => route.fulfill({ status: 200, body: "", headers: { "content-type": "application/pdf" } })],
  ] as const) {
    test(`${caso}: avisa y no descarga nada`, async ({ page }) => {
      await page.route(PUBLIC_TERMS, (route) => route.fulfill({ json: TERMS }));
      await page.route("**/api/terms/public/pdf", responder);
      const dialog = await openRegistrationTerms(page);
      let downloads = 0;
      page.on("download", () => { downloads += 1; });

      await dialog.getByRole("button", { name: "Descargar PDF" }).click();

      await expect(dialog.getByRole("alert")).toContainText("No pudimos descargar el PDF. Inténtalo de nuevo.");
      expect(downloads).toBe(0);
    });
  }

  test("doble clic: una sola petición mientras descarga", async ({ page }) => {
    await page.route(PUBLIC_TERMS, (route) => route.fulfill({ json: TERMS }));
    let calls = 0;
    let release!: () => void;
    const answered = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/terms/public/pdf", async (route) => {
      calls += 1;
      await answered;
      await route.fulfill({ status: 200, body: Buffer.from("%PDF-1.4"), headers: { "content-type": "application/pdf" } });
    });
    const dialog = await openRegistrationTerms(page);

    const button = dialog.getByRole("button", { name: "Descargar PDF" });
    // Dos clics en el mismo instante, antes de que React deshabilite el botón: los frena busyRef.
    await button.evaluate((element) => { (element as HTMLButtonElement).click(); (element as HTMLButtonElement).click(); });
    await expect(dialog.getByRole("button", { name: "Descargando…" })).toBeDisabled();
    const download = page.waitForEvent("download");
    release();
    expect((await download).suggestedFilename()).toBe("terminos-y-condiciones.pdf");
    expect(calls).toBe(1);
  });
});
