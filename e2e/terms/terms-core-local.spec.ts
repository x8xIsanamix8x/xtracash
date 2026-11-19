import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

/*
 * SPEC-03 · Aviso de términos de punta a punta: navegador → BFF → core-api local real (spec 020).
 * Solo con CORE_LOCAL_E2E=1. Necesita el core en CORE_API_URL (p. ej. http://localhost:8090), la app levantada con
 * ese mismo CORE_API_URL y a `testuser` activado en una empresa propia (TERMS_E2E_COMPANY = id de la empresa). Las
 * contraseñas se leen del realm de desarrollo (`core-api/keycloak/realm-export.json`) y no se imprimen.
 */
const enabled = process.env.CORE_LOCAL_E2E === "1";
const CORE = process.env.CORE_API_URL ?? "http://localhost:8090";
const COMPANY = process.env.TERMS_E2E_COMPANY ?? "";
const DATABASE = process.env.CORE_LOCAL_DB ?? "coreapi_e2e542";
const EMAIL = "testuser@impulsa.local";
const REALM = "../core-api/keycloak/realm-export.json";

test.describe.configure({ mode: "serial" });
test.skip(!enabled, "Solo contra core local (CORE_LOCAL_E2E=1)");

function passwordOf(username: string): string {
  const realm = JSON.parse(readFileSync(REALM, "utf8")) as { users: { username: string; credentials: { value: string }[] }[] };
  const user = realm.users.find((candidate) => candidate.username === username);
  if (!user) throw new Error(`No está ${username} en el realm`);
  return user.credentials[0].value;
}

async function coreJson(path: string, init: RequestInit = {}) {
  const response = await fetch(`${CORE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

async function superadminToken(): Promise<string> {
  const { status, body } = await coreJson("/api/admin/login", {
    method: "POST",
    body: JSON.stringify({ identifier: "bo_superadmin", password: passwordOf("bo_superadmin") }),
  });
  expect(status).toBe(200);
  return body.accessToken as string;
}

async function publish(token: string, version: string) {
  const { status, body } = await coreJson("/api/admin/terminos", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ empresaId: COMPANY, version, texto: `TÉRMINOS ${version}\n\n1. Prueba de punta a punta.` }),
  });
  expect(status).toBe(201);
  return body.versionId as string;
}

function accountId(): string {
  return execFileSync("docker", ["exec", "core-api-postgres", "psql", "-U", "coreapi", "-d", DATABASE, "-tAc",
    `select id from identity_customer_account where email = '${EMAIL}'`], { encoding: "utf8" }).trim();
}

async function signIn(page: Page) {
  await page.goto("/?auth=required");
  await page.getByRole("textbox", { name: "Correo electrónico" }).fill(EMAIL);
  await page.getByRole("textbox", { name: "Contraseña" }).fill(passwordOf("testuser"));
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/\/home/);
}

const gate = (page: Page) => page.getByRole("dialog", { name: "Actualizamos nuestros términos y condiciones" });

test("una versión nueva de su empresa bloquea, se acepta en la app y queda la constancia APP", async ({ page }) => {
  expect(COMPANY, "TERMS_E2E_COMPANY").not.toBe("");
  const token = await superadminToken();
  const stamp = Date.now().toString(36);
  const versionId = await publish(token, `e2e-${stamp}`);

  await signIn(page);
  await expect(gate(page)).toBeVisible();
  await expect(gate(page).getByText(`Versión e2e-${stamp}`)).toBeVisible();
  await expect(gate(page).getByRole("document", { name: "Texto completo de términos" })).toContainText("Prueba de punta a punta");
  await page.screenshot({ path: "evidencia/terminos/core-local-aviso.png" });

  await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(gate(page)).toHaveCount(0);
  await page.goto("/installments");
  await expect(gate(page)).toHaveCount(0);

  const { status, body } = await coreJson(`/api/admin/clientes/${accountId()}/terminos`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(status).toBe(200);
  expect(body.terminosPendientes).toBe(false);
  expect(body.aceptaciones[0]).toMatchObject({ versionId, canal: "APP" });
});

test("con la sesión abierta se publica otra versión: la siguiente acción abre el aviso y no aceptar lleva al login", async ({ page }) => {
  const token = await superadminToken();
  await signIn(page);
  await expect(gate(page)).toHaveCount(0);

  await publish(token, `e2e-b-${Date.now().toString(36)}`);
  await page.goto("/installments");
  await expect(gate(page)).toBeVisible();

  await gate(page).getByRole("button", { name: "No aceptar y cerrar sesión" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(page.getByRole("textbox", { name: "Contraseña" })).toBeVisible();

  const status = await page.request.get("/api/terms/status");
  expect(status.status()).toBe(401);
});

test("tras no aceptar, al volver a entrar el aviso sigue ahí y aceptar desbloquea las operaciones de Impúlsate Móvil", async ({ page }) => {
  await signIn(page);
  await expect(gate(page)).toBeVisible();
  const blocked = await page.request.get("/api/home/summary");
  expect(blocked.status()).toBe(428);
  expect(await blocked.json()).toEqual({ error: "terms_pending" });

  await gate(page).getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(gate(page)).toHaveCount(0);
  const open = await page.request.get("/api/home/summary");
  expect(open.status()).toBe(200);
});
