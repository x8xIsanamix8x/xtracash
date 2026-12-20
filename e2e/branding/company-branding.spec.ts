import type { BrowserContext } from "@playwright/test";

import { expect, test } from "../support/app";

/** IMOV-664: la app toma el color y el logo que la empresa carga en el backoffice. */

const customCompanyId = "8f1c6a52-4b1e-4d2f-9a07-3c5e1b9d0a44";
const plainCompanyId = "2d9e4f10-7a3b-4c5d-8e6f-0a1b2c3d4e5f";
const TEAL = "rgb(15, 118, 110)"; // #0F766E
const IMPULSA_ORANGE = "rgb(255, 120, 0)";
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

function line(lineaId: string, empresaId: string, nombre: string) {
  return {
    lineaId,
    numeroTarjeta: "48273915",
    empresa: { id: empresaId, codigo: nombre.toUpperCase(), nombre, tipoServicio: "FINANCIAMIENTO", logoUrl: null },
    descripcionPlan: "Pago Móvil · 3 cuotas",
    limite: { bs: 30000, usd: 300 },
    disponible: { bs: 21800, usd: 218 },
    usado: { bs: 8200, usd: 82 },
    estado: "ACTIVA",
    estadoPago: "AL_DIA",
    pagoMinimo: { bs: 0, usd: 0 },
    pagoTotal: { bs: 8200, usd: 82 },
    fechaLimite: null,
  };
}

const customLine = line("5bd51eed-aae7-4b11-bf07-e12894ae655f", customCompanyId, "Transportes Andinos");
const plainLine = line("7c1e2a3b-4d5e-4f60-8172-93a4b5c6d7e8", plainCompanyId, "Ferretería Central");

function branding(empresaId: string, overrides: Record<string, unknown> = {}) {
  return {
    branding: {
      empresaId,
      color: "#0F766E",
      initials: "TA",
      isDefault: false,
      hasLogo: true,
      ...overrides,
    },
  };
}

async function serveLogo(context: BrowserContext, status = 200) {
  await context.route("**/api/branding/*/logo", (route) => status === 200
    ? route.fulfill({ status, contentType: "image/png", body: PNG_1PX })
    : route.fulfill({ status, json: { error: "not_found" } }));
}

async function ctaBackground(page: import("@playwright/test").Page) {
  return page
    .getByRole("link", { name: "Usar mi disponible" })
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
}

test.describe("Personalización de la empresa en la app", () => {
  test("aplica el color y el logo propios y los conserva en las demás pantallas", async ({ page, context, bff }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await bff.respond("**/api/home/lines", { body: { lineas: [customLine] } });
    await bff.respond(`**/api/branding/${customCompanyId}`, { body: branding(customCompanyId) });
    await serveLogo(context);

    await page.goto("/home");
    await expect(page.locator("html")).toHaveAttribute("data-company-brand", customCompanyId);
    await expect.poll(() => ctaBackground(page)).toBe(TEAL);
    await expect(page.locator(`header img[data-company-logo='${customCompanyId}']`).first()).toBeVisible();
    // La marca de negocio no cambia: sigue siendo la base de Impúlsate.
    await expect(page.locator("html")).toHaveAttribute("data-brand", "default");

    await bff.respond("**/api/installments", { body: { schedules: [], consumptions: [] } });
    await page.goto("/installments");
    await expect(page.locator("html")).toHaveAttribute("data-company-brand", customCompanyId);
    await expect(page.locator(`img[data-company-logo='${customCompanyId}']`).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("si el logo no carga muestra las iniciales de la empresa", async ({ page, context, bff }) => {
    await bff.respond("**/api/home/lines", { body: { lineas: [customLine] } });
    await bff.respond(`**/api/branding/${customCompanyId}`, { body: branding(customCompanyId) });
    await serveLogo(context, 404);

    await page.goto("/home");
    const initials = page.locator(`header [data-company-initials='${customCompanyId}']`).first();
    await expect(initials).toBeVisible();
    await expect(initials).toHaveText("TA");
  });

  test("sin personalización la app se ve con la marca por defecto", async ({ page, bff }) => {
    await bff.respond("**/api/home/lines", { body: { lineas: [customLine] } });
    await bff.respond(`**/api/branding/${customCompanyId}`, {
      body: branding(customCompanyId, { isDefault: true, hasLogo: false }),
    });

    await page.goto("/home");
    await expect(page.getByRole("link", { name: "Usar mi disponible" })).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-company-brand", /.+/);
    await expect.poll(() => ctaBackground(page)).toBe(IMPULSA_ORANGE);
    await expect(page.locator("header img").first()).toHaveAttribute("src", /isotipo-impulsa\.png/);
  });

  test("si la consulta de la marca falla la app sigue funcionando con su marca base", async ({ page, bff }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await bff.respond("**/api/home/lines", { body: { lineas: [customLine] } });
    // Sin simular /api/branding: el mock general responde 503.

    await page.goto("/home");
    await expect(page.getByRole("link", { name: "Usar mi disponible" })).toBeVisible();
    await expect.poll(() => bff.calls(`/api/branding/${customCompanyId}`)).toBeGreaterThan(0);
    await expect.poll(() => ctaBackground(page)).toBe(IMPULSA_ORANGE);
    expect(errors).toEqual([]);
  });

  test("una empresa con color propio pero sin logo muestra sus iniciales", async ({ page, bff }) => {
    await bff.respond("**/api/home/lines", { body: { lineas: [customLine] } });
    await bff.respond(`**/api/branding/${customCompanyId}`, {
      body: branding(customCompanyId, { hasLogo: false }),
    });

    await page.goto("/home");
    await expect.poll(() => ctaBackground(page)).toBe(TEAL);
    await expect(page.locator(`header [data-company-initials='${customCompanyId}']`).first()).toHaveText("TA");
    await expect(page.locator("header img[src*='isotipo-impulsa']")).toHaveCount(0);
    expect(bff.calls(`/api/branding/${customCompanyId}/logo`)).toBe(0);
  });

  test("al cambiar de empresa cambian el color y el logo", async ({ page, context, bff }) => {
    await bff.respond("**/api/home/lines", { body: { lineas: [customLine, plainLine] } });
    await bff.respond(`**/api/branding/${customCompanyId}`, { body: branding(customCompanyId) });
    await bff.respond(`**/api/branding/${plainCompanyId}`, {
      body: branding(plainCompanyId, { isDefault: true, hasLogo: false, initials: "FC" }),
    });
    await serveLogo(context);

    await page.goto("/home");
    await expect(page.locator("html")).toHaveAttribute("data-company-brand", customCompanyId);
    await expect.poll(() => ctaBackground(page)).toBe(TEAL);

    await page.getByRole("button", { name: /Línea Ferretería Central/ }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-company-brand", /.+/);
    await expect.poll(() => ctaBackground(page)).toBe(IMPULSA_ORANGE);

    await page.getByRole("button", { name: /Línea Transportes Andinos/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-company-brand", customCompanyId);
    await expect.poll(() => ctaBackground(page)).toBe(TEAL);
  });
});
