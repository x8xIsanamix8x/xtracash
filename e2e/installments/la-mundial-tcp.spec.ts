import {
  consumptionDetail,
  coreFixture,
  expect,
  paymentData,
  test,
} from "../support/app";

const clinicaId = "01a0cb0e-8dcf-70d3-a1cf-bd74d4efaeb3";

test.describe("La Mundial de Seguros · Tema dinámico, logo y flujo TCP", () => {
  test("tema por defecto de Impúlsate sin regresión visual", async ({ page, bff }) => {
    void bff;
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/home");
    await expect(page.getByRole("link", { name: "Usar mi disponible" })).toBeVisible();

    await expect(page.locator("html")).toHaveAttribute("data-brand", "default");
    const headerImg = page.locator("header img").first();
    await expect(headerImg).toHaveAttribute("src", /isotipo-impulsa\.png/);

    const ctaBg = await page
      .getByRole("link", { name: "Usar mi disponible" })
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(ctaBg).toBe("rgb(255, 120, 0)");
    expect(errors).toEqual([]);
  });

  test("aplica tema, Poppins y logo de La Mundial desde /api/home/summary", async ({ page, bff }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    const summary = coreFixture<Record<string, unknown>>("resumen");
    await bff.respond("**/api/home/summary", {
      body: {
        ...summary,
        companyCode: "LA_MUNDIAL",
        serviceType: "TCP",
      },
    });

    await page.goto("/home");
    await expect(page.getByRole("link", { name: "Usar mi disponible" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-brand", "la-mundial");

    const headerImg = page.locator("header img").first();
    await expect(headerImg).toHaveAttribute("src", /la-mundial-isotipo\.png/);

    const ctaBg = await page
      .getByRole("link", { name: "Usar mi disponible" })
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(ctaBg).toBe("rgb(13, 110, 253)");

    const cardBg = await page
      .locator("section[aria-labelledby='home-balance-title']")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(cardBg).toBe("rgb(0, 34, 79)");
    expect(errors).toEqual([]);
  });

  test("flujo TCP en cuotas: estado ABONADA, comisiones de corte y abono libre MONTO", async ({ page, bff }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    const summary = coreFixture<Record<string, unknown>>("resumen");
    await bff.respond("**/api/home/summary", {
      body: { ...summary, companyCode: "LA_MUNDIAL", serviceType: "TCP" },
    });
    await bff.respond(`**/api/installments/${clinicaId}`, {
      body: consumptionDetail((core) => {
        core.installments[0] = { ...core.installments[0], status: "ABONADA", isNext: true };
      }),
    });
    await bff.respond(`**/api/installments/${clinicaId}/payment-data`, {
      body: paymentData(({ consumption }) => {
        const target = consumption.nextInstallment as Record<string, unknown>;
        const breakdown = target.breakdown as Record<string, unknown>;
        breakdown.commissions = { bs: "1500.00", usd: "1.75" };
      }),
    });

    await page.goto("/home");
    await expect(page.locator("html")).toHaveAttribute("data-brand", "la-mundial");

    await page.goto(`/installments/${clinicaId}`);
    await expect(page.getByText("Abonada")).toBeVisible();

    const montoRadio = page.getByRole("radio", { name: "Abonar otro monto" });
    await expect(montoRadio).toBeVisible();
    await montoRadio.check();
    await expect(page.getByText(/comisiones → intereses → mora → capital/i)).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver instrucciones de pago" })).toHaveAttribute(
      "href",
      `/installments/${clinicaId}/payment?option=MONTO`,
    );

    await page.getByRole("link", { name: "Ver instrucciones de pago" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Instrucciones de pago" })).toBeVisible();
    await expect(page.getByText("Monto libre a transferir")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
