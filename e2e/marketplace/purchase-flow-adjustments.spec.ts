import type { Page } from "@playwright/test";
import { expect, test, type BffMock } from "../support/app";

// Ajustes del flujo de compra pedidos en la revisión con Andrés (specs locales SPEC-02..06).
const productId = "01919b3e-7c2a-7d10-9f3e-2b6c8a4d5e81";
const purchaseId = "01919b3e-7c2a-7d10-9f3e-2b6c8a4d5e82";
const evidence = (name: string) => `test-results/evidencia-marketplace/${name}.png`;

/** Captura de evidencia sin menús a medio cerrar ni el indicador de Next en desarrollo. */
async function capture(page: Page, name: string) {
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: evidence(name) });
}

const destination = {
  banco: "Banco Venezolano de Crédito", codigoBanco: "0104", documento: "J500887043",
  telefono: "04142642085", nombre: "IMPULSA VENTURE CAPITAL C.A.", cuenta: "01040002506026272540",
};
const openPurchase = {
  id: purchaseId, estado: "PENDIENTE", etapa: "PAGAR_INICIAL", consumoId: null,
  producto: { id: productId, version: 1, nombre: "Panel solar" },
  precio: "6000.00", pagoInicial: { usdt: "1950.00", bs: "32522.64" }, pagarA: destination,
};

function plan(percentage = "30") {
  return {
    precio: { usdt: "6000.00" },
    disponible: { usdt: "796.50" },
    cupoUsable: true,
    opcionesInicial: ["30", "40", "50", "60", "70", "80", "90", "100"].map((porcentaje) => ({
      porcentaje, inicial: { usdt: String(Number(porcentaje) * 60) }, pagoInicial: { usdt: String(Number(porcentaje) * 60 + 150) },
      aFinanciar: { usdt: String(6000 - Number(porcentaje) * 60) }, cuotas: 8, montoCuota: { usdt: "525.00" },
    })),
    plan: {
      inicialPorcentaje: percentage, inicial: { usdt: String(Number(percentage) * 60) },
      pagoInicial: { usdt: String(Number(percentage) * 60 + 150) }, aFinanciar: { usdt: String(6000 - Number(percentage) * 60) },
      cuotas: 8, frecuencia: "QUINCENAL", montoCuota: { usdt: "525.00" },
      servicioLegal: { usdt: "30.00" }, servicioAdministrativo: { usdt: "120.00" },
      valida: true, alcanzaCupo: true, calendario: [],
    },
  };
}

async function mockMarketplace(bff: BffMock, withOpenPurchase: boolean) {
  await bff.respond(`**/api/marketplace/catalogo/${productId}`, {
    body: { id: productId, nombre: "Panel solar", precio: { usdt: "6000.00" }, imagenes: [] },
  });
  await bff.respond(`**/api/marketplace/catalogo/${productId}/planes**`, (url) => ({ body: plan(url.searchParams.get("inicialPorcentaje") ?? "30") }));
  await bff.respond("**/api/marketplace/marketplace/horario", { body: { abierto: true } });
  await bff.respond("**/api/marketplace/marketplace/cupo", { body: { estado: "ABIERTA", disponible: { usdt: "796.50" } } });
  await bff.respond("**/api/marketplace/compras**", (url, method) => {
    if (url.pathname.endsWith("/compras") && method === "POST") return { status: 201, body: { id: purchaseId } };
    if (url.pathname.endsWith("/compras")) return { body: withOpenPurchase ? [openPurchase] : [] };
    return { body: openPurchase };
  });
  await bff.respond("**/api/installments/banks", { body: [{ code: "0171", name: "Banco Activo" }, { code: "0134", name: "Banesco" }] });
}

async function openPayment(page: Page) {
  await page.goto(`/marketplace/${productId}?compraId=${purchaseId}`);
  await expect(page.getByRole("heading", { name: "Realizar pago" })).toBeVisible();
}

/** El formulario del método va en el mismo cuadro blanco que los datos de Pago móvil y Transferencia. */
async function expectPaymentCard(page: Page, testId: string, fields: string[]) {
  const card = page.getByTestId(testId);
  await expect(card).toBeVisible();
  const style = await card.evaluate((element) => { const css = getComputedStyle(element); return { bg: css.backgroundColor, border: css.borderTopWidth, radius: css.borderTopLeftRadius }; });
  expect(style).toEqual({ bg: "rgb(255, 255, 255)", border: "1px", radius: "16px" });
  for (const field of fields) await expect(card.getByLabel(field, { exact: true })).toBeVisible();
  await expect(card.getByRole("button", { name: /Solicitar OTP|Confirmar cobro|Enviar reporte de inicial/ })).toHaveCount(0);
}

function sheet(page: Page) {
  return page.getByRole("dialog", { name: /Plan de cuotas|Revisar compra|Realizar pago/ });
}

test("el botón deshabilitado queda en una franja opaca y no se mezcla con el texto de abajo", async ({ page, bff }) => {
  await mockMarketplace(bff, false);
  await page.goto(`/marketplace/${productId}`);
  await page.getByRole("button", { name: "Ir a plan de compra" }).click();
  await expect(page.getByText("Hoy pagas")).toBeVisible();

  // La cotización tarda: el botón queda deshabilitado mientras se recalcula el plan.
  await page.route(`**/api/marketplace/catalogo/${productId}/planes**`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.fallback();
  });
  const slider = page.getByRole("slider", { name: "Porcentaje de inicial" });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  const button = page.getByRole("button", { name: "Continuar" });
  await expect(button).toBeDisabled();
  await expect(page.getByText("Actualizando el plan…")).toBeVisible();

  const footer = page.getByTestId("purchase-flow-footer");
  expect(await footer.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(240, 239, 255)");
  // Deshabilitado es el gris sólido acordado (sin transparencia), una vez terminada la transición de MUI.
  await expect.poll(() => button.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(213, 213, 222)");
  expect(await button.evaluate((element) => getComputedStyle(element).opacity)).toBe("1");
  // Nada del contenido queda por encima de la franja: cerca de su borde superior solo está la franja.
  const onTop = await footer.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 8);
    return Boolean(hit && element.contains(hit));
  });
  expect(onTop).toBe(true);
  await capture(page, "1-boton-deshabilitado-sin-superponer");
  await expect(button).toBeEnabled({ timeout: 15_000 });
});

test("el desglose del pago inicial se abre como una lista alineada", async ({ page, bff }) => {
  await mockMarketplace(bff, false);
  await page.goto(`/marketplace/${productId}`);
  await page.getByRole("button", { name: "Ir a plan de compra" }).click();
  const toggle = page.getByRole("button", { name: "Ver desglose del pago inicial" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const breakdown = page.getByTestId("initial-payment-breakdown");
  await expect(breakdown.getByText("Servicio legal")).toBeVisible();
  await expect(breakdown.getByText("USDT 30,00")).toBeVisible();
  await expect(breakdown.getByText("Servicio administrativo")).toBeVisible();
  await expect(breakdown.getByText("USDT 120,00")).toBeVisible();
  await expect(breakdown.getByText("Monto financiado")).toBeVisible();
  await expect(page.getByText(/El pago de hoy incluye los servicios aplicables/)).toHaveCount(0);
  await breakdown.scrollIntoViewIfNeeded();
  await capture(page, "6-desglose-abierto");
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("la hoja mide lo mismo en todas las etapas y deja ver el producto detrás", async ({ page, bff }) => {
  await mockMarketplace(bff, false);
  await page.goto(`/marketplace/${productId}`);
  await page.getByRole("button", { name: "Ir a plan de compra" }).click();
  await expect(page.getByRole("button", { name: "Continuar" })).toBeEnabled();
  const planHeight = (await sheet(page).boundingBox())!.height;
  await capture(page, "4a-fondo-plan");

  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu compra" })).toBeVisible();
  expect((await sheet(page).boundingBox())!.height).toBeCloseTo(planHeight, 0);

  await page.getByRole("button", { name: "Pagar" }).click();
  await expect(page.getByRole("heading", { name: "Realizar pago" })).toBeVisible();
  const paymentBox = (await sheet(page).boundingBox())!;
  expect(paymentBox.height).toBeCloseTo(planHeight, 0);
  // Arriba queda una franja de la ficha del producto.
  expect(paymentBox.y).toBeGreaterThan(100);
  await capture(page, "4b-fondo-realizar-pago");
});

test("los datos de pago aparecen al elegir el método y se reemplazan al cambiarlo", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await openPayment(page);
  await expect(page.getByRole("button", { name: "Listo - Ya pagué" })).toHaveCount(0);

  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "Pago móvil" }).click();
  await expect(page.getByText("Datos para Pago Móvil")).toBeVisible();
  await expect(page.getByText("0414 264 2085").or(page.getByText("04142642085"))).toBeVisible();
  await expect(page.getByRole("button", { name: "Listo - Ya pagué" })).toBeEnabled();
  await capture(page, "3a-pago-movil-al-elegir");

  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "Transferencia" }).click();
  await expect(page.getByText("Datos para transferencia")).toBeVisible();
  await expect(page.getByText("Datos para Pago Móvil")).toHaveCount(0);
  await capture(page, "3b-transferencia-al-elegir");

  await page.getByRole("button", { name: "Listo - Ya pagué" }).click();
  await expect(page.getByText("Reporta el pago realizado")).toBeVisible();
  await page.getByRole("button", { name: "Volver a instrucciones" }).click();
  await expect(page.getByText("Datos para transferencia")).toBeVisible();
});

test("C2P muestra su formulario al elegirlo y envía el documento con el tipo elegido", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond(`**/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`, { body: { solicitada: true, otp: "1234" } });
  await openPayment(page);
  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "C2P" }).click();
  await expect(page.getByRole("button", { name: "Solicitar OTP" })).toBeVisible();

  await page.getByRole("combobox", { name: "Banco del pagador" }).click();
  await page.getByRole("option", { name: "Banesco" }).click();
  await page.getByLabel("Teléfono afiliado a C2P").fill("04141122556");
  await page.getByRole("combobox", { name: "Tipo", exact: true }).click();
  await page.getByRole("option", { name: "J", exact: true }).click();
  const number = page.getByLabel("Documento del pagador (opcional)");
  await number.fill("12a3456789");
  await expect(number).toHaveValue("123456789");
  await expectPaymentCard(page, "c2p-card", ["Teléfono afiliado a C2P", "Documento del pagador (opcional)"]);
  await capture(page, "5-c2p-tipo-de-documento");

  await page.getByRole("button", { name: "Solicitar OTP" }).click();
  await expect.poll(() => bff.sentBodies(`/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`).length).toBe(1);
  expect(bff.sentBodies(`/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`)[0]).toMatchObject({ documentoPagador: "J123456789" });
  // El código OTP también queda dentro del cuadro de C2P.
  await expectPaymentCard(page, "c2p-card", ["Código OTP (4 a 8 dígitos)"]);
  await page.getByTestId("c2p-card").scrollIntoViewIfNeeded();
  await capture(page, "7b-c2p-en-cuadro-con-otp");
});


async function fillReport(page: Page, method: "Pago móvil" | "Transferencia") {
  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: method }).click();
  await page.getByRole("button", { name: "Listo - Ya pagué" }).click();
  await page.getByRole("combobox", { name: "Banco desde el que pagaste" }).click();
  await page.getByRole("option", { name: "Banesco" }).click();
  await page.getByLabel("Teléfono de origen").fill("04141122556");
  await page.getByLabel("Referencia (4 a 20 dígitos)").fill("123456");
}

async function fillC2p(page: Page) {
  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "C2P" }).click();
  await page.getByRole("combobox", { name: "Banco del pagador" }).click();
  await page.getByRole("option", { name: "Banesco" }).click();
  await page.getByLabel("Teléfono afiliado a C2P").fill("04141122556");
}

test("el reporte envía el documento compuesto con el tipo elegido", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond(`**/api/marketplace/compras/${purchaseId}/pago-inicial`, { body: { ok: true } });
  await openPayment(page);
  await fillReport(page, "Pago móvil");
  await page.getByRole("combobox", { name: "Tipo", exact: true }).click();
  await page.getByRole("option", { name: "E", exact: true }).click();
  await page.getByLabel("Documento del pagador (opcional)").fill("84123456");
  await expectPaymentCard(page, "report-card", ["Monto realmente pagado (Bs.)", "Teléfono de origen", "Documento del pagador (opcional)", "Referencia (4 a 20 dígitos)", "Fecha de pago"]);
  await expect(page.getByTestId("report-card").getByText("Reporta el pago realizado")).toBeVisible();
  await page.getByTestId("report-card").scrollIntoViewIfNeeded();
  await capture(page, "7a-reporte-en-cuadro");
  await page.getByRole("button", { name: "Enviar reporte de inicial" }).click();
  await expect.poll(() => bff.sentBodies(`/api/marketplace/compras/${purchaseId}/pago-inicial`).length).toBe(1);
  expect(bff.sentBodies(`/api/marketplace/compras/${purchaseId}/pago-inicial`)[0]).toMatchObject({ documentoPagador: "E84123456", metodo: "PAGO_MOVIL" });
});

test("el reporte sin número de documento no envía documento del pagador", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond(`**/api/marketplace/compras/${purchaseId}/pago-inicial`, { body: { ok: true } });
  await openPayment(page);
  await fillReport(page, "Pago móvil");
  await page.getByRole("button", { name: "Enviar reporte de inicial" }).click();
  await expect.poll(() => bff.sentBodies(`/api/marketplace/compras/${purchaseId}/pago-inicial`).length).toBe(1);
  expect(bff.sentBodies(`/api/marketplace/compras/${purchaseId}/pago-inicial`)[0]).not.toHaveProperty("documentoPagador");
});

const GENERIC_ERROR = "No pudimos completar la operación. Revisa tu conexión e inténtalo nuevamente.";
for (const [name, failure, message] of [
  ["5xx", { status: 503, body: { error: "unavailable" } }, GENERIC_ERROR],
  ["referencia usada", { status: 409, body: { diagnostic: { code: "REFERENCIA_USADA" } } }, "Esta referencia ya fue reportada. Verifica el estado de la compra antes de volver a intentar."],
  ["fuera de horario", { status: 409, body: { diagnostic: { code: "FUERA_DE_HORARIO" } } }, "El pago inicial solo se puede reportar dentro del horario de atención."],
  // Hoy un 401 del BFF de Marketplace se muestra como error genérico, sin llevar al login (comportamiento previo).
  ["sesión vencida", { status: 401, body: { error: "unauthorized" } }, GENERIC_ERROR],
] as const) {
  test(`al reportar con ${name}, se muestra su error y el cliente sigue en el reporte`, async ({ page, bff }) => {
    await mockMarketplace(bff, true);
    await bff.respond(`**/api/marketplace/compras/${purchaseId}/pago-inicial`, failure);
    await openPayment(page);
    await fillReport(page, "Transferencia");
    await page.getByRole("button", { name: "Enviar reporte de inicial" }).click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByText("Reporta el pago realizado")).toBeVisible();
  });
}

test("si se cae la red al reportar, se muestra el error y los datos quedan escritos", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.disconnect(`**/api/marketplace/compras/${purchaseId}/pago-inicial`);
  await openPayment(page);
  await fillReport(page, "Transferencia");
  await page.getByRole("button", { name: "Enviar reporte de inicial" }).click();
  await expect(page.getByText(GENERIC_ERROR)).toBeVisible();
  await expect(page.getByLabel("Referencia (4 a 20 dígitos)")).toHaveValue("123456");
});

test("si se cae la red al pedir el OTP, se muestra el error y se puede reintentar", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.disconnect(`**/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`);
  await openPayment(page);
  await fillC2p(page);
  await page.getByRole("button", { name: "Solicitar OTP" }).click();
  await expect(page.getByText(GENERIC_ERROR)).toBeVisible();
  await expect(page.getByRole("button", { name: "Solicitar OTP" })).toBeEnabled();
});

test("si el banco falla al generar el OTP (5xx), se muestra su error y se puede volver a pedir", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond(`**/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`, { status: 502, body: { diagnostic: { code: "C2P_OTP_FALLIDO" } } });
  await openPayment(page);
  await fillC2p(page);
  await page.getByRole("button", { name: "Solicitar OTP" }).click();
  await expect(page.getByText("El banco no pudo generar el OTP. Puedes volver a solicitarlo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Solicitar OTP" })).toBeEnabled();
});

test("al pedir el OTP con la sesión vencida (401), se muestra el error y no se avanza", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond(`**/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`, { status: 401, body: { error: "unauthorized" } });
  await openPayment(page);
  await fillC2p(page);
  await page.getByRole("button", { name: "Solicitar OTP" }).click();
  await expect(page.getByText(GENERIC_ERROR)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmar cobro" })).toHaveCount(0);
});

test("con el OTP ya pedido, cambiar de método y volver a C2P lo conserva sin pedirlo de nuevo", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond(`**/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`, { body: { solicitada: true, otp: "1234" } });
  await openPayment(page);
  await fillC2p(page);
  await page.getByRole("button", { name: "Solicitar OTP" }).click();
  await expect(page.getByRole("button", { name: "Confirmar cobro" })).toBeVisible();

  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "Pago móvil" }).click();
  await expect(page.getByRole("button", { name: "Confirmar cobro" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "C2P" }).click();
  await expect(page.getByLabel("Código OTP (4 a 8 dígitos)")).toHaveValue("1234");
  await expect(page.getByRole("button", { name: "Confirmar cobro" })).toBeEnabled();
  expect(bff.sentBodies(`/api/marketplace/compras/${purchaseId}/pago-inicial/c2p/otp`)).toHaveLength(1);
});

test("con datos de destino incompletos se avisa y no se puede marcar el pago", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond(`**/api/marketplace/compras/${purchaseId}`, { body: { ...openPurchase, pagarA: { banco: "Banesco", codigoBanco: "0134", documento: "J500887043" } } });
  await bff.respond("**/api/marketplace/datos-pago", { status: 503, body: { error: "not_configured" } });
  await openPayment(page);
  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "Transferencia" }).click();
  await expect(page.getByText(/No recibimos todos los datos de destino para este método/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Listo - Ya pagué" })).toBeDisabled();
});

test("fuera de horario se avisa en la pantalla de pago y no se puede marcar el pago", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond("**/api/marketplace/marketplace/horario", { body: { abierto: false } });
  await openPayment(page);
  await expect(page.getByText("Fuera del horario de atención")).toBeVisible();
  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "Pago móvil" }).click();
  await expect(page.getByRole("button", { name: "Listo - Ya pagué" })).toBeDisabled();
});

test("si no carga el directorio de bancos, C2P lo avisa y no deja pedir el OTP", async ({ page, bff }) => {
  await mockMarketplace(bff, true);
  await bff.respond("**/api/installments/banks", { status: 503, body: { error: "unavailable" } });
  await openPayment(page);
  await page.getByRole("combobox", { name: "Tipo de pago" }).click();
  await page.getByRole("option", { name: "C2P" }).click();
  await expect(page.getByText(/No se pudo cargar el directorio de bancos/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Solicitar OTP" })).toBeDisabled();
});
