import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import test from "node:test";

process.env.CORE_API_URL = "http://core.test/";

const core = await import("../../src/features/terms/server/coreTerms.ts");
const { termsFailure } = await import("../../src/features/terms/server/termsRoute.ts");
const { isCoreTermsPending, termsPendingResponse } = await import("../../src/features/terms/server/termsPending.ts");
const service = await import("../../src/features/terms/services/terms.ts");
const { isTermsPendingResponse, observeTermsPending } = await import("../../src/features/terms/termsFetchObserver.ts");
const { isTermsVersionId } = await import("../../src/features/terms/contract.ts");

const VERSION_ID = "0b6f8e0e-5a3c-4c1e-9f7a-1d2e3f4a5b6c";
const signal = () => new AbortController().signal;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function mockFetch(t, handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    calls.push({ url: String(input), init });
    return handler(String(input), init);
  };
  t.after(() => { globalThis.fetch = original; });
  return calls;
}
const coreError = (type, status = null, code = null) => (error) =>
  error instanceof core.CoreTermsError && error.type === type && error.status === status && error.code === code;

test("isTermsVersionId solo acepta UUID", () => {
  assert.equal(isTermsVersionId(VERSION_ID), true);
  assert.equal(isTermsVersionId(VERSION_ID.toUpperCase()), true);
  for (const value of ["", "abc", 12, null, undefined, `${VERSION_ID}x`]) assert.equal(isTermsVersionId(value), false);
});

test("estado: llama a Core con el token y devuelve el booleano", async (t) => {
  const calls = mockFetch(t, () => json({ terminosPendientes: true, versionVigenteId: VERSION_ID, version: "v2" }));
  assert.equal(await core.getTermsStatusFromCore("tok", signal()), true);
  assert.equal(calls[0].url, "http://core.test/api/terminos/estado");
  assert.equal(calls[0].init.headers.Authorization, "Bearer tok");
  assert.equal(calls[0].init.cache, "no-store");
});

test("estado: formato inválido, JSON roto, red y HTTP con codigo", async (t) => {
  let next = () => json({ terminosPendientes: "si" });
  mockFetch(t, () => next());
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("protocol"));
  next = () => json([true]);
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("protocol"));
  next = () => new Response("no-json", { status: 200 });
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("protocol", 200));
  next = () => { throw new TypeError("offline"); };
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("network"));
  next = () => json({ codigo: "CUENTA_NO_ENCONTRADA" }, 404);
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("http", 404, "CUENTA_NO_ENCONTRADA"));
  next = () => new Response("", { status: 500 });
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("http", 500, null));
  next = () => json({ codigo: 7 }, 400);
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("http", 400, null));
});

test("sin CORE_API_URL válido es error de configuración y no llama a Core", async (t) => {
  const calls = mockFetch(t, () => json({}));
  const saved = process.env.CORE_API_URL;
  t.after(() => { process.env.CORE_API_URL = saved; });
  process.env.CORE_API_URL = "";
  await assert.rejects(core.getTermsStatusFromCore("tok", signal()), coreError("configuration"));
  assert.equal(calls.length, 0);
});

test("vigentes: mapea versión y texto, sin huella ni alcance", async (t) => {
  const body = { versionId: VERSION_ID, version: "v2", alcance: "EMPRESA", vigenteDesde: "2026-11-20T00:00:00Z", texto: "TÉRMINOS\n1. Uno", huella: "abc" };
  const calls = mockFetch(t, () => json(body));
  assert.deepEqual(await core.getCurrentTermsFromCore("tok", signal()), { versionId: VERSION_ID, version: "v2", text: "TÉRMINOS\n1. Uno" });
  assert.equal(calls[0].url, "http://core.test/api/terminos/vigentes");
});

test("vigentes: rechaza cada campo inválido", async (t) => {
  const valid = { versionId: VERSION_ID, version: "v2", texto: "x" };
  let next = valid;
  mockFetch(t, () => json(next));
  for (const broken of [
    { ...valid, versionId: "no-uuid" },
    { ...valid, version: "" },
    { ...valid, version: "   " },
    { ...valid, version: "x".repeat(21) },
    { ...valid, version: 2 },
    { ...valid, texto: "" },
    { ...valid, texto: "  " },
    { ...valid, texto: null },
    null,
  ]) {
    next = broken;
    await assert.rejects(core.getCurrentTermsFromCore("tok", signal()), coreError("protocol"));
  }
  next = { ...valid, version: "x".repeat(20) };
  assert.equal((await core.getCurrentTermsFromCore("tok", signal())).version.length, 20);
});

test("aceptación: envía solo el versionId y exige que Core confirme esa versión", async (t) => {
  let next = () => json({ versionId: VERSION_ID, version: "v2", aceptadaEl: "2026-11-19T10:00:00Z" });
  const calls = mockFetch(t, () => next());
  assert.deepEqual(await core.acceptTermsInCore("tok", VERSION_ID, signal()), { accepted: true });
  assert.equal(calls[0].url, "http://core.test/api/terminos/aceptacion");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");
  assert.equal(calls[0].init.body, JSON.stringify({ versionId: VERSION_ID }));
  next = () => json({ versionId: "otra" });
  await assert.rejects(core.acceptTermsInCore("tok", VERSION_ID, signal()), coreError("protocol"));
  next = () => json({ codigo: "VERSION_NO_VIGENTE", versionVigenteId: VERSION_ID }, 409);
  await assert.rejects(core.acceptTermsInCore("tok", VERSION_ID, signal()), coreError("http", 409, "VERSION_NO_VIGENTE"));
});

test("termsFailure traduce cada error de Core sin reenviar su cuerpo", () => {
  const E = core.CoreTermsError;
  const cases = [
    [new E("configuration"), 503, "service_unavailable"],
    [new E("network"), 503, "service_unavailable"],
    [new E("protocol"), 502, "invalid_upstream_response"],
    [new E("http", 404, "SIN_TERMINOS"), 404, "no_terms"],
    [new E("http", 404, "CUENTA_NO_ENCONTRADA"), 404, "account_not_found"],
    [new E("http", 404, null), 502, "upstream_error"],
    [new E("http", 409, "VERSION_NO_VIGENTE"), 409, "version_outdated"],
    [new E("http", 409, "OTRO"), 502, "upstream_error"],
    [new E("http", 400, null), 400, "invalid_request"],
    [new E("http", 429, null), 503, "service_unavailable"],
    [new E("http", 500, null), 503, "service_unavailable"],
    [new E("http", 503, null), 503, "service_unavailable"],
    [new E("http", 403, null), 502, "upstream_error"],
    [new E("http", null, null), 502, "upstream_error"],
    [new Error("otro"), 503, "service_unavailable"],
  ];
  for (const [error, status, code] of cases) {
    assert.deepEqual(termsFailure(error), { status, body: { error: code } }, `${error.type} ${error.status} ${error.code}`);
  }
});

test("el 428 de Core se reconoce en cualquier error con status y da la respuesta uniforme", async () => {
  assert.equal(isCoreTermsPending(Object.assign(new Error("http"), { status: 428 })), true);
  assert.equal(isCoreTermsPending(new core.CoreTermsError("http", 428)), true);
  for (const value of [new core.CoreTermsError("http", 403), new Error("x"), null, undefined, "428", { status: "428" }]) {
    assert.equal(isCoreTermsPending(value), false);
  }
  const response = termsPendingResponse();
  assert.equal(response.status, 428);
  assert.deepEqual(await response.json(), { error: "terms_pending" });
  assert.match(response.headers.get("cache-control"), /no-store/);
});

test("servicio del navegador: estado, texto y aceptación", async (t) => {
  let next = () => json({ pending: true });
  const calls = mockFetch(t, (url, init) => next(url, init));
  assert.equal(await service.fetchTermsPending(signal()), true);
  assert.equal(calls[0].url, "/api/terms/status");
  assert.equal(calls[0].init.credentials, "same-origin");

  next = () => json({ versionId: VERSION_ID, version: "v2", text: "Texto" });
  assert.deepEqual(await service.fetchCurrentTerms(signal()), { versionId: VERSION_ID, version: "v2", text: "Texto" });

  next = () => json({ accepted: true });
  await service.acceptTerms(VERSION_ID, signal());
  const last = calls.at(-1);
  assert.equal(last.url, "/api/terms/acceptance");
  assert.equal(last.init.method, "POST");
  assert.equal(last.init.headers["Content-Type"], "application/json");
  assert.equal(last.init.body, JSON.stringify({ versionId: VERSION_ID }));
});

test("servicio del navegador: cada error se reduce a lo que la pantalla decide", async (t) => {
  let next;
  mockFetch(t, () => next());
  const fails = (type) => (error) => error instanceof service.TermsServiceError && error.type === type;

  next = () => json({ error: "unauthenticated" }, 401);
  await assert.rejects(service.fetchTermsPending(signal()), fails("unauthenticated"));
  next = () => json({ error: "version_outdated" }, 409);
  await assert.rejects(service.acceptTerms(VERSION_ID, signal()), fails("version_outdated"));
  next = () => json({ error: "otro" }, 409);
  await assert.rejects(service.acceptTerms(VERSION_ID, signal()), fails("unavailable"));
  next = () => json({ error: "service_unavailable" }, 503);
  await assert.rejects(service.fetchCurrentTerms(signal()), fails("unavailable"));
  next = () => new Response("<html>", { status: 200 });
  await assert.rejects(service.fetchTermsPending(signal()), fails("unavailable"));
  next = () => json(null);
  await assert.rejects(service.fetchTermsPending(signal()), fails("unavailable"));
  next = () => json({ pending: "true" });
  await assert.rejects(service.fetchTermsPending(signal()), fails("unavailable"));
  next = () => json({ versionId: "x", version: "v2", text: "t" });
  await assert.rejects(service.fetchCurrentTerms(signal()), fails("unavailable"));
  next = () => json({ versionId: VERSION_ID, version: "", text: "t" });
  await assert.rejects(service.fetchCurrentTerms(signal()), fails("unavailable"));
  next = () => json({ versionId: VERSION_ID, version: "v2", text: "" });
  await assert.rejects(service.fetchCurrentTerms(signal()), fails("unavailable"));
  next = () => json({ accepted: false });
  await assert.rejects(service.acceptTerms(VERSION_ID, signal()), fails("unavailable"));
  next = () => { throw new TypeError("offline"); };
  await assert.rejects(service.fetchTermsPending(signal()), fails("unavailable"));
  next = () => { throw Object.assign(new Error("aborted"), { name: "AbortError" }); };
  await assert.rejects(service.fetchTermsPending(signal()), (error) => error.name === "AbortError");
});

test("observador: solo un 428 de un BFF propio que no sea de términos", () => {
  const origin = "https://app.test";
  assert.equal(isTermsPendingResponse("/api/installments", 428, origin), true);
  assert.equal(isTermsPendingResponse(new URL("https://app.test/api/home/summary"), 428, origin), true);
  assert.equal(isTermsPendingResponse({ url: "https://app.test/api/x" }, 428, origin), true);
  assert.equal(isTermsPendingResponse("/api/installments", 409, origin), false);
  assert.equal(isTermsPendingResponse("/api/terms/status", 428, origin), false);
  assert.equal(isTermsPendingResponse("https://otro.test/api/x", 428, origin), false);
  assert.equal(isTermsPendingResponse("/home", 428, origin), false);
  assert.equal(isTermsPendingResponse("http://[mal", 428, origin), false);
});

test("observador: avisa sin tocar la respuesta y se desinstala", async () => {
  const responses = { "/api/installments": 428, "/api/home/summary": 200 };
  const original = async (input) => new Response("cuerpo", { status: responses[input] });
  const target = { fetch: original, location: { origin: "https://app.test" } };
  let seen = 0;
  const restore = observeTermsPending(target, () => { seen += 1; });
  assert.notEqual(target.fetch, original);

  const blocked = await target.fetch("/api/installments");
  assert.equal(blocked.status, 428);
  assert.equal(await blocked.text(), "cuerpo");
  assert.equal(seen, 1);
  await target.fetch("/api/home/summary");
  assert.equal(seen, 1);

  restore();
  assert.equal(target.fetch, original);
  const replaced = async () => new Response(null);
  const restoreAgain = observeTermsPending(target, () => {});
  target.fetch = replaced;
  restoreAgain();
  assert.equal(target.fetch, replaced, "no pisa un fetch que otro instaló después");
});

test("títulos de cláusula: líneas cortas en mayúsculas, sin confundir el cuerpo", async () => {
  const { isTermsHeading } = await import("../../src/features/terms/termsText.ts");
  for (const line of ["1. OBJETO", "TÉRMINOS Y CONDICIONES DE USO DE IMPÚLSATE MÓVIL", "  15. LEY APLICABLE Y JURISDICCIÓN "]) {
    assert.equal(isTermsHeading(line), true, line);
  }
  for (const line of ["", "   ", "2.1. Usuario: persona natural.", "Versión de prueba · Monster 1795116147", "123.", "A".repeat(91)]) {
    assert.equal(isTermsHeading(line), false, line);
  }
});

test("texto público: el BFF lo pide a Core sin token y el navegador lo valida", async (t) => {
  let next = () => json({ versionId: VERSION_ID, version: "2026-07", texto: "TÉRMINOS", huella: "h", vigenteDesde: "2026-07-01T00:00:00Z" });
  const calls = mockFetch(t, (url, init) => next(url, init));
  assert.deepEqual(await core.getPublicTermsFromCore(signal()), { versionId: VERSION_ID, version: "2026-07", text: "TÉRMINOS" });
  assert.equal(calls[0].url, "http://core.test/api/terminos/general/vigente");
  assert.equal(calls[0].init.headers, undefined);
  next = () => json({ codigo: "SIN_TERMINOS" }, 404);
  await assert.rejects(core.getPublicTermsFromCore(signal()), (error) => error.code === "SIN_TERMINOS");

  next = () => json({ versionId: VERSION_ID, version: "2026-07", text: "TÉRMINOS" });
  assert.equal((await service.fetchPublicTerms(signal())).text, "TÉRMINOS");
  assert.equal(calls.at(-1).url, "/api/terms/public");
  next = () => json({ error: "service_unavailable" }, 503);
  await assert.rejects(service.fetchPublicTerms(signal()), (error) => error.type === "unavailable");
});
