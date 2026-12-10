import { expect, test, type Page } from "../support/app";

// SPEC-02 · Aviso de términos pendientes (core-api spec 020).

const VERSION_ID = "0b6f8e0e-5a3c-4c1e-9f7a-1d2e3f4a5b6c";
const NEW_VERSION_ID = "7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
const TEXT = "TÉRMINOS Y CONDICIONES DE IMPÚLSATE MÓVIL\n\n1. Objeto\nEstos términos regulan el uso de la app.\n\n"
  + Array.from({ length: 40 }, (_, i) => `${i + 2}. Cláusula de prueba número ${i + 2}.`).join("\n");
const current = (versionId = VERSION_ID, version = "v2") => ({ versionId, version, text: TEXT });
const evidence = (page: Page, name: string) =>
  page.screenshot({ path: `evidencia/terminos/${name}.png`, fullPage: false });

const gate = (page: Page) => page.getByRole("dialog", { name: "Actualizamos nuestros términos y condiciones" });

test.describe("SPEC-02 · Aviso de términos", () => {
  test("sin términos pendientes no aparece el aviso", async ({ page, bff }) => {
    await page.goto("/home");
    await expect(page.getByRole("region", { name: "Deuda total acumulada" })).toBeVisible();
    await expect(gate(page)).toHaveCount(0);
    expect(bff.calls("/api/terms/status")).toBeGreaterThan(0);
    expect(bff.calls("/api/terms/current")).toBe(0);
  });

  test("con términos pendientes el aviso muestra la versión real y no se cierra con Escape", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: current() });
    await page.goto("/home");

    const dialog = gate(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Versión v2")).toBeVisible();
    await expect(dialog.getByRole("document", { name: "Texto completo de términos" })).toContainText("1. Objeto");
    await expect(dialog).not.toContainText("demostración");
    await evidence(page, "aviso-terminos-pendientes");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
  });

  test("aceptar registra la versión mostrada y el aviso no vuelve al navegar", async ({ page, bff }) => {
    let pending = true;
    await bff.respond("**/api/terms/status", () => ({ body: { pending } }));
    await bff.respond("**/api/terms/current", { body: current() });
    await bff.respond("**/api/terms/acceptance", () => {
      pending = false;
      return { body: { accepted: true } };
    });
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
    await expect(gate(page)).toHaveCount(0);
    expect(bff.sentBodies("/api/terms/acceptance")).toEqual([{ versionId: VERSION_ID }]);

    await page.goto("/profile");
    await expect(gate(page)).toHaveCount(0);
  });

  test("no aceptar cierra la sesión, lleva al login y dice por qué (criterio 8)", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: current() });
    await bff.respond("**/api/auth/logout", { body: { authenticated: false } });
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "No aceptar y cerrar sesión" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/");
    expect(bff.calls("/api/auth/logout")).toBe(1);
    expect(bff.calls("/api/terms/acceptance")).toBe(0);
    await expect(page.getByText("Tu sesión ha expirado")).toHaveCount(0);
    await expect(page.getByText("Cerramos tu sesión")).toBeVisible();
    await expect(page.getByText(/No aceptaste los nuevos términos y condiciones/)).toBeVisible();
    await expect(page.getByLabel(/Contraseña/).first()).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
  });

  test("si cerrar la sesión falla lo dice y deja reintentar", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: current() });
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "No aceptar y cerrar sesión" }).click();
    await expect(gate(page).getByRole("alert")).toHaveText("No pudimos cerrar tu sesión. Inténtalo de nuevo.");
    await expect(gate(page).getByRole("button", { name: "No aceptar y cerrar sesión" })).toBeEnabled();
  });

  test("un 428 en una operación abre el aviso en ese momento y, al aceptar, la pantalla recarga sus datos", async ({ page, bff }) => {
    let accepted = false;
    await bff.respond("**/api/home/summary", () => accepted
      ? { body: { error: "x" }, status: 503 }
      : { status: 428, body: { error: "terms_pending" } });
    await bff.respond("**/api/terms/current", { body: current() });
    await bff.respond("**/api/terms/acceptance", () => {
      accepted = true;
      return { body: { accepted: true } };
    });
    await page.goto("/home");

    await expect(gate(page)).toBeVisible();
    const summaryCalls = bff.calls("/api/home/summary");
    await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
    await expect(gate(page)).toHaveCount(0);
    await expect.poll(() => bff.calls("/api/home/summary")).toBeGreaterThan(summaryCalls);
  });

  test("si se publicó otra versión mientras leía, carga la nueva y lo avisa", async ({ page, bff }) => {
    let latest = false;
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", () => ({ body: latest ? current(NEW_VERSION_ID, "v3") : current() }));
    await bff.respond("**/api/terms/acceptance", () => {
      latest = true;
      return { status: 409, body: { error: "version_outdated" } };
    });
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
    await expect(gate(page).getByText("Versión v3")).toBeVisible();
    await expect(gate(page)).toContainText("Se publicó una versión más reciente. Revísala antes de aceptar.");
    await evidence(page, "aviso-terminos-version-nueva");
  });

  test("si el texto no carga muestra el error y Reintentar", async ({ page, bff }) => {
    let fail = true;
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", () => (fail
      ? { status: 503, body: { error: "service_unavailable" } }
      : { body: current() }));
    await page.goto("/home");

    const dialog = gate(page);
    await expect(dialog.getByRole("alert")).toContainText("No pudimos cargar los términos.");
    await expect(dialog.getByRole("button", { name: "Aceptar y continuar" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "No aceptar y cerrar sesión" })).toBeEnabled();
    await evidence(page, "aviso-terminos-error-carga");

    fail = false;
    await dialog.getByRole("button", { name: "Reintentar" }).click();
    await expect(dialog.getByText("Versión v2")).toBeVisible();
  });

  test("si aceptar falla lo dice y el aviso sigue abierto", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: current() });
    await bff.respond("**/api/terms/acceptance", { status: 503, body: { error: "service_unavailable" } });
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
    await expect(gate(page).getByRole("alert")).toHaveText("No pudimos registrar tu aceptación. Inténtalo de nuevo.");
    await expect(gate(page).getByRole("button", { name: "Aceptar y continuar" })).toBeEnabled();
  });

  test("sin conexión al aceptar lo dice igual", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: current() });
    await bff.disconnect("**/api/terms/acceptance");
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
    await expect(gate(page).getByRole("alert")).toHaveText("No pudimos registrar tu aceptación. Inténtalo de nuevo.");
  });

  test("con la sesión vencida va a sesión vencida", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: current() });
    await bff.respond("**/api/terms/acceptance", { status: 401, body: { error: "unauthenticated" } });
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
    await expect(page.getByText("Tu sesión ha expirado")).toBeVisible();
  });

  test("si el texto responde 401 va a sesión vencida", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { status: 401, body: { error: "unauthenticated" } });
    await page.goto("/home");

    await expect(page.getByText("Tu sesión ha expirado")).toBeVisible();
    await expect(gate(page)).toHaveCount(0);
  });

  test("si la consulta del estado falla no muestra el aviso", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { status: 503, body: { error: "service_unavailable" } });
    await page.goto("/home");
    await expect(page.getByRole("region", { name: "Deuda total acumulada" })).toBeVisible();
    await expect(gate(page)).toHaveCount(0);
    expect(bff.calls("/api/terms/current")).toBe(0);
  });

  test("no aceptar y volver a entrar en la misma pestaña muestra el aviso usable, sin restos de la sesión anterior", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: current() });
    await bff.respond("**/api/auth/logout", { body: { authenticated: false } });
    await bff.respond("**/api/auth/login", { body: { authenticated: true, expiresAt: Date.now() + 3_600_000 } });
    await page.goto("/home");

    await gate(page).getByRole("button", { name: "No aceptar y cerrar sesión" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await page.getByRole("textbox", { name: "Correo electrónico" }).fill("cliente@ejemplo.com");
    await page.getByRole("textbox", { name: "Contraseña" }).fill("Clave-de-prueba-1");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page).toHaveURL(/\/home/);

    await expect(gate(page).getByText("Versión v2")).toBeVisible();
    await expect(gate(page).getByRole("button", { name: "Aceptar y continuar" })).toBeEnabled();
    await expect(gate(page).getByRole("button", { name: "No aceptar y cerrar sesión" })).toBeEnabled();
  });

  test("una respuesta con formato inválido se trata como error de carga", async ({ page, bff }) => {
    await bff.respond("**/api/terms/status", { body: { pending: true } });
    await bff.respond("**/api/terms/current", { body: { versionId: "no-uuid", version: "v2", text: "x" } });
    await page.goto("/home");

    await expect(gate(page).getByRole("alert")).toContainText("No pudimos cargar los términos.");
  });

  test("al volver a la pestaña con una versión nueva aparece el aviso", async ({ page, bff }) => {
    let pending = false;
    await bff.respond("**/api/terms/status", () => ({ body: { pending } }));
    await bff.respond("**/api/terms/current", { body: current() });
    await page.goto("/home");
    await expect(page.getByRole("region", { name: "Deuda total acumulada" })).toBeVisible();
    await expect(gate(page)).toHaveCount(0);

    pending = true;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(gate(page)).toBeVisible();
  });
});
