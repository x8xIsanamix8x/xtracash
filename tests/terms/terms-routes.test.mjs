import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

// SPEC-01: el runner de términos (renovación y reintento) y el 428 reenviado por cada BFF existente.
process.env.CORE_API_URL = "http://core.test";
process.env.AUTH_SESSION_SECRET = "s".repeat(48);

const { NextRequest } = await import("next/server.js");
const statusRoute = await import("../../src/app/api/terms/status/route.ts");
const currentRoute = await import("../../src/app/api/terms/current/route.ts");
const acceptanceRoute = await import("../../src/app/api/terms/acceptance/route.ts");

const VERSION_ID = "0b6f8e0e-5a3c-4c1e-9f7a-1d2e3f4a5b6c";
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const tokens = (access) => json({ tokenType: "Bearer", accessToken: access, expiresIn: 300, refreshToken: `${access}-refresh`, refreshExpiresIn: 1800 });

function marker({ accessExpiresAt = Date.now() + 3_600_000, refreshExpiresAt = Date.now() + 7_200_000 } = {}) {
  const payload = Buffer.from(JSON.stringify({ version: 1, accessExpiresAt, refreshExpiresAt })).toString("base64url");
  return `${payload}.${createHmac("sha256", process.env.AUTH_SESSION_SECRET).update(payload).digest("base64url")}`;
}

function request(path, { method = "GET", body, session = {}, headers = {}, cookies = true } = {}) {
  const cookie = cookies
    ? `impulsate-access=access-1; impulsate-refresh=refresh-1; impulsate-session=${marker(session)}`
    : "";
  return new NextRequest(`http://app.test${path}`, {
    method,
    headers: { ...(cookie ? { cookie } : {}), host: "app.test", ...headers },
    ...(body === undefined ? {} : { body }),
  });
}

/** Core simulado: responde según la ruta y registra cada llamada con su token. */
function mockCore(t, handlers) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const auth = init.headers?.Authorization ?? init.headers?.authorization ?? null;
    calls.push({ path: url.pathname, auth, method: init.method ?? "GET" });
    const handler = handlers[url.pathname];
    if (!handler) return json({ error: "sin simular" }, 599);
    return handler({ auth, calls, init });
  };
  t.after(() => { globalThis.fetch = original; });
  return calls;
}
const setCookies = (response) => response.headers.getSetCookie().map((value) => value.split("=")[0]);

test("status: 200 con la sesión vigente y sin renovar", async (t) => {
  const calls = mockCore(t, { "/api/terminos/estado": () => json({ terminosPendientes: true }) });
  const response = await statusRoute.GET(request("/api/terms/status"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { pending: true });
  assert.deepEqual(calls.map((call) => [call.path, call.auth]), [["/api/terminos/estado", "Bearer access-1"]]);
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("current: renueva antes si el token venció y rota las cookies", async (t) => {
  const calls = mockCore(t, {
    "/api/refresh": () => tokens("access-2"),
    "/api/terminos/vigentes": () => json({ versionId: VERSION_ID, version: "v2", texto: "Texto", huella: "h", alcance: "GENERAL" }),
  });
  const response = await currentRoute.GET(request("/api/terms/current", { session: { accessExpiresAt: Date.now() - 1 } }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { versionId: VERSION_ID, version: "v2", text: "Texto" });
  assert.deepEqual(calls.map((call) => [call.path, call.auth]), [
    ["/api/refresh", "Bearer refresh-1"],
    ["/api/terminos/vigentes", "Bearer access-2"],
  ]);
  assert.ok(setCookies(response).includes("impulsate-access"));
});

test("un 401 de Core renueva una vez y reintenta con el token nuevo", async (t) => {
  const calls = mockCore(t, {
    "/api/refresh": () => tokens("access-2"),
    "/api/terminos/estado": ({ auth }) => (auth === "Bearer access-1" ? json({}, 401) : json({ terminosPendientes: false })),
  });
  const response = await statusRoute.GET(request("/api/terms/status"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { pending: false });
  assert.deepEqual(calls.map((call) => call.path), ["/api/terminos/estado", "/api/refresh", "/api/terminos/estado"]);
  assert.ok(setCookies(response).includes("impulsate-session"));
});

test("un segundo 401 cierra la sesión: 401 y cookies borradas", async (t) => {
  mockCore(t, { "/api/refresh": () => tokens("access-2"), "/api/terminos/estado": () => json({}, 401) });
  const response = await statusRoute.GET(request("/api/terms/status"));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "unauthenticated" });
  assert.ok(setCookies(response).includes("impulsate-access"));
});

test("si ya renovó por vencido y Core da 401, no renueva otra vez", async (t) => {
  const calls = mockCore(t, { "/api/refresh": () => tokens("access-2"), "/api/terminos/estado": () => json({}, 401) });
  const response = await statusRoute.GET(request("/api/terms/status", { session: { accessExpiresAt: Date.now() - 1 } }));
  assert.equal(response.status, 401);
  assert.equal(calls.filter((call) => call.path === "/api/refresh").length, 1);
});

test("refresh rechazado = 401; refresh caído = 503", async (t) => {
  let refresh = () => json({}, 400);
  mockCore(t, { "/api/refresh": () => refresh(), "/api/terminos/estado": () => json({}, 401) });
  assert.equal((await statusRoute.GET(request("/api/terms/status"))).status, 401);
  refresh = () => json({}, 500);
  const response = await statusRoute.GET(request("/api/terms/status"));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "service_unavailable" });
});

test("sin cookies 401; sin AUTH_SESSION_SECRET 503", async (t) => {
  mockCore(t, {});
  assert.equal((await statusRoute.GET(request("/api/terms/status", { cookies: false }))).status, 401);
  const saved = process.env.AUTH_SESSION_SECRET;
  t.after(() => { process.env.AUTH_SESSION_SECRET = saved; });
  process.env.AUTH_SESSION_SECRET = "";
  assert.equal((await statusRoute.GET(request("/api/terms/status"))).status, 503);
});

test("errores de Core: red 503, 5xx 503, formato 502, 404 sin términos", async (t) => {
  let estado;
  mockCore(t, { "/api/terminos/estado": () => estado(), "/api/terminos/vigentes": () => estado() });
  estado = () => { throw new TypeError("offline"); };
  assert.equal((await statusRoute.GET(request("/api/terms/status"))).status, 503);
  estado = () => json({}, 502);
  assert.equal((await statusRoute.GET(request("/api/terms/status"))).status, 503);
  estado = () => json({ terminosPendientes: "no" });
  const invalid = await statusRoute.GET(request("/api/terms/status"));
  assert.equal(invalid.status, 502);
  assert.deepEqual(await invalid.json(), { error: "invalid_upstream_response" });
  estado = () => json({ codigo: "SIN_TERMINOS", detail: "interno" }, 404);
  const none = await currentRoute.GET(request("/api/terms/current"));
  assert.equal(none.status, 404);
  assert.deepEqual(await none.json(), { error: "no_terms" });
  assert.match(none.headers.get("cache-control"), /no-store/, "los errores no se guardan en caché");
});

test("acceptance: 200, 409 de versión vieja y sin reenviar el cuerpo de Core", async (t) => {
  let answer = () => json({ versionId: VERSION_ID, version: "v2", aceptadaEl: "2026-11-19T10:00:00Z" });
  const calls = mockCore(t, { "/api/terminos/aceptacion": ({ init }) => { calls.at(-1).body = init.body; return answer(); } });
  const accept = () => acceptanceRoute.POST(request("/api/terms/acceptance", {
    method: "POST",
    body: JSON.stringify({ versionId: VERSION_ID }),
    headers: { "content-type": "application/json", origin: "http://app.test" },
  }));
  const ok = await accept();
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { accepted: true });
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].body, JSON.stringify({ versionId: VERSION_ID }));

  answer = () => json({ codigo: "VERSION_NO_VIGENTE", versionVigenteId: "otra", detail: "secreto" }, 409);
  const outdated = await accept();
  assert.equal(outdated.status, 409);
  assert.deepEqual(await outdated.json(), { error: "version_outdated" });
});

// El 428 de Core en cada BFF de Impúlsate Móvil: llega al navegador como 428 terms_pending, sin renovar la sesión.
const blocked = () => json({ status: 428, codigo: "TERMINOS_PENDIENTES" }, 428);
const routes = [
  ["home/summary", () => import("../../src/app/api/home/summary/route.ts"), "/api/home/summary"],
  ["profile/personal-info", () => import("../../src/app/api/profile/personal-info/route.ts"), "/api/profile/personal-info"],
  ["credit-movements", () => import("../../src/app/api/credit-movements/route.ts"), "/api/credit-movements"],
  ["installments", () => import("../../src/app/api/installments/route.ts"), "/api/installments"],
  ["mobile-payment/context", () => import("../../src/app/api/mobile-payment/context/route.ts"), "/api/mobile-payment/context"],
  ["notifications", () => import("../../src/app/api/notifications/route.ts"), "/api/notifications"],
  ["marketplace", () => import("../../src/app/api/marketplace/[...segments]/route.ts"), "/api/marketplace/catalogo", { params: Promise.resolve({ segments: ["catalogo"] }) }],
];
for (const [name, load, path, context] of routes) {
  test(`428 de Core en ${name} → 428 terms_pending`, async (t) => {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (input) => { calls.push(new URL(String(input)).pathname); return blocked(); };
    t.after(() => { globalThis.fetch = original; });
    const route = await load();
    const response = await route.GET(request(path), context);
    assert.equal(response.status, 428, name);
    assert.deepEqual(await response.json(), { error: "terms_pending" });
    assert.ok(!calls.includes("/api/refresh"), `${name} no debe renovar la sesión`);
  });
}

test("public: 200 sin cookies ni token; 404 sin términos; caída 503; formato 502", async (t) => {
  const publicRoute = await import("../../src/app/api/terms/public/route.ts");
  let answer = () => json({ versionId: VERSION_ID, version: "2026-07", texto: "TÉRMINOS", huella: "h" });
  const calls = mockCore(t, { "/api/terminos/general/vigente": () => answer() });
  const ok = await publicRoute.GET(request("/api/terms/public", { cookies: false }));
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { versionId: VERSION_ID, version: "2026-07", text: "TÉRMINOS" });
  assert.equal(calls[0].auth, null);
  assert.equal(ok.headers.get("cache-control"), "public, max-age=60");

  answer = () => json({ codigo: "SIN_TERMINOS", detail: "interno" }, 404);
  const none = await publicRoute.GET(request("/api/terms/public", { cookies: false }));
  assert.equal(none.status, 404);
  assert.deepEqual(await none.json(), { error: "no_terms" });
  assert.match(none.headers.get("cache-control"), /no-store/, "los errores no se guardan en caché");
  answer = () => { throw new TypeError("offline"); };
  assert.equal((await publicRoute.GET(request("/api/terms/public", { cookies: false }))).status, 503);
  answer = () => json({ codigo: "ERROR_INTERNO", detail: "traza interna" }, 500);
  const down = await publicRoute.GET(request("/api/terms/public", { cookies: false }));
  assert.equal(down.status, 503);
  assert.doesNotMatch(await down.text(), /traza interna/, "no reenvía el cuerpo de Core");
  answer = () => json({ versionId: "x" });
  assert.equal((await publicRoute.GET(request("/api/terms/public", { cookies: false }))).status, 502);
});

test("public pdf: reenvía el PDF de Core sin cookies, con su nombre y caché; errores como el texto público", async (t) => {
  const pdfRoute = await import("../../src/app/api/terms/public/pdf/route.ts");
  const pdf = (headers = {}, body = "%PDF-1.4 prueba") => new Response(body, {
    status: 200,
    headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="terminos-y-condiciones-01-12-2026-2.pdf"', ...headers },
  });
  let answer = () => pdf();
  const calls = mockCore(t, { "/api/terminos/general/vigente.pdf": () => answer() });

  const ok = await pdfRoute.GET(request("/api/terms/public/pdf", { cookies: false }));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "application/pdf");
  assert.equal(ok.headers.get("content-disposition"), 'attachment; filename="terminos-y-condiciones-01-12-2026-2.pdf"');
  assert.equal(ok.headers.get("cache-control"), "public, max-age=60");
  assert.equal(ok.headers.get("x-content-type-options"), "nosniff");
  assert.equal(Buffer.from(await ok.arrayBuffer()).toString(), "%PDF-1.4 prueba");
  assert.equal(calls[0].auth, null, "sin token ni cookies");

  answer = () => pdf({ "content-disposition": 'attachment; filename="../../otro.exe"' });
  const renamed = await pdfRoute.GET(request("/api/terms/public/pdf", { cookies: false }));
  assert.equal(renamed.headers.get("content-disposition"), 'attachment; filename="terminos-y-condiciones.pdf"', "nombre inesperado: el de siempre");

  const failures = [
    [() => json({ codigo: "SIN_TERMINOS", detail: "interno" }, 404), 404, { error: "no_terms" }],
    [() => { throw new TypeError("offline"); }, 503, { error: "service_unavailable" }],
    [() => json({ codigo: "ERROR_INTERNO", detail: "traza" }, 500), 503, { error: "service_unavailable" }],
    [() => json({ versionId: "x" }), 502, { error: "invalid_upstream_response" }],
    [() => pdf({}, ""), 502, { error: "invalid_upstream_response" }],
    [() => pdf({ "content-length": String(6 * 1024 * 1024) }), 502, { error: "invalid_upstream_response" }],
  ];
  for (const [response, status, body] of failures) {
    answer = response;
    const failed = await pdfRoute.GET(request("/api/terms/public/pdf", { cookies: false }));
    assert.equal(failed.status, status);
    assert.deepEqual(await failed.json(), body);
    assert.match(failed.headers.get("cache-control"), /no-store/, "los errores no se guardan en caché");
  }
});
