import assert from "node:assert/strict";
import test from "node:test";

import {
  ACTIVATION_DOCUMENT_MAX_BYTES,
  keepActivationDigits,
  normalizeActivationName,
  validateActivationDetails,
  validateActivationDocument,
  validateActivationIdentity,
  isActivationNationality,
} from "../../src/features/preloaded-activation/validation.ts";
import { getActivationHeaders } from "../../src/features/preloaded-activation/server/activationHeaders.ts";
import { matchesPublicHost } from "../../src/features/preloaded-activation/server/activationOrigin.ts";

test("el header de activación siempre va: con el secreto configurado o con el valor por defecto de Core", () => {
  const porDefecto = { "X-Activation-Key": "impulsa-activacion-precargado" };
  assert.deepEqual(getActivationHeaders(undefined), porDefecto);
  assert.deepEqual(getActivationHeaders("   "), porDefecto);
  assert.deepEqual(getActivationHeaders(" sandbox-secret "), { "X-Activation-Key": "sandbox-secret" });
});

test("el origen se compara con el host público, no con la dirección interna del servidor", () => {
  const sitio = "https://impulsate-app.sandbox.impulsa.vc";
  assert.equal(matchesPublicHost(sitio, "impulsate-app.sandbox.impulsa.vc", "10.0.1.5:3000"), true);
  assert.equal(matchesPublicHost(sitio, null, "impulsate-app.sandbox.impulsa.vc"), true);
  assert.equal(matchesPublicHost(sitio, "impulsate-app.sandbox.impulsa.vc, interno", "x"), true);
  assert.equal(matchesPublicHost(null, null, null), true);
  assert.equal(matchesPublicHost("https://otro-sitio.example", "impulsate-app.sandbox.impulsa.vc", "x"), false);
  assert.equal(matchesPublicHost(sitio, null, null), false);
  assert.equal(matchesPublicHost("no-es-una-url", "impulsate-app.sandbox.impulsa.vc", null), false);
});

test("la activación admite cédulas V y E", () => {
  assert.equal(isActivationNationality("V"), true);
  assert.equal(isActivationNationality("E"), true);
  assert.equal(isActivationNationality("J"), false);
  assert.equal(isActivationNationality(undefined), false);
});

test("la identidad acepta únicamente 5–9 dígitos y un correo con formato válido", () => {
  assert.deepEqual(validateActivationIdentity("12345678", "persona@example.test"), {});
  assert.equal(validateActivationIdentity("1234", "persona@example.test").cedula, "Ingresa una cédula de 5 a 9 números.");
  assert.ok(validateActivationIdentity("12345678", "sin-correo").correo);
  assert.equal(keepActivationDigits("V-12.345.678abc"), "12345678");
});

test("los datos editables requieren nombre, apellido y teléfono válidos", () => {
  assert.deepEqual(validateActivationDetails({ nombre: "Ana María", apellido: "Pérez-Gómez", telefono: "04141234567" }), {});
  assert.deepEqual(validateActivationDetails({ nombre: "Daysbel Katerine", apellido: "Alfonzo Rojas", telefono: "04125823664" }), {});
  assert.deepEqual(validateActivationDetails({ nombre: "\u200cDaysbel Katerine", apellido: "Alfonzo Rojas", telefono: "04125823664" }), {});
  assert.equal(normalizeActivationName("\u200cDaysbel Katerine\u200c"), "Daysbel Katerine");
  assert.ok(validateActivationDetails({ nombre: "", apellido: "Pérez", telefono: "04141234567" }).nombre);
  assert.ok(validateActivationDetails({ nombre: "Ana", apellido: "Pérez", telefono: "abc" }).telefono);
  assert.match(validateActivationDetails({ nombre: "Ana", apellido: "Pérez", telefono: "4142388898" }).telefono, /04121234567/);
  assert.ok(validateActivationDetails({ nombre: "Ana", apellido: "Pérez", telefono: "+58 414-1234567" }).telefono);
  assert.ok(validateActivationDetails({ nombre: "Ana", apellido: "Pérez", telefono: "04131234567" }).telefono);
});

test("los documentos admiten JPEG, PNG o WEBP no vacíos de hasta 5 MB", () => {
  const file = (name, options) => new File([new Uint8Array([1])], name, options);
  assert.equal(validateActivationDocument(file("cedula.jpg", { type: "image/jpeg" })), null);
  assert.match(validateActivationDocument(file("cedula.gif", { type: "image/gif" })), /JPG, PNG o WEBP/);
  assert.match(validateActivationDocument(file("vacio.png", { type: "image/png" }).slice(0, 0)), /vacío/);
  const oversized = { name: "grande.png", size: ACTIVATION_DOCUMENT_MAX_BYTES + 1, type: "image/png" };
  assert.match(validateActivationDocument(oversized), /5 MB/);
});

test("las dos fotos juntas no pueden pasar el límite del hosting (1dfppz4m2jz)", async () => {
  const { ACTIVATION_UPLOAD_MAX_BYTES, validateActivationUpload } = await import("../../src/features/preloaded-activation/validation.ts");
  assert.equal(validateActivationUpload({ size: 1024 * 1024 }, { size: 1024 * 1024 }), null);
  assert.equal(validateActivationUpload({ size: ACTIVATION_UPLOAD_MAX_BYTES / 2 }, { size: ACTIVATION_UPLOAD_MAX_BYTES / 2 }), null);
  assert.match(validateActivationUpload({ size: ACTIVATION_UPLOAD_MAX_BYTES }, { size: 1 }), /pesan demasiado/);
});

test("la foto se reduce a 1600 px por el lado mayor sin agrandar las chicas", async () => {
  const { scaledImageSize, compressActivationImage } = await import("../../src/features/preloaded-activation/compressImage.ts");
  assert.deepEqual(scaledImageSize(4000, 3000), { width: 1600, height: 1200 });
  assert.deepEqual(scaledImageSize(3000, 4000), { width: 1200, height: 1600 });
  assert.deepEqual(scaledImageSize(800, 600), { width: 800, height: 600 });
  const liviana = new File([new Uint8Array(10)], "cedula.jpg", { type: "image/jpeg" });
  assert.equal(await compressActivationImage(liviana), liviana);
});

test("el 413 del hosting y los 5xx sin JSON se distinguen del error genérico", async () => {
  const { submitPreloadedActivation, resendActivationEmail } = await import("../../src/features/preloaded-activation/services/activation.ts");
  const originalFetch = globalThis.fetch;
  const codeFor = async (response, call = () => submitPreloadedActivation(new FormData(), new AbortController().signal)) => {
    globalThis.fetch = async () => response;
    try { await call(); return "OK"; } catch (error) { return error.code; }
  };
  try {
    assert.equal(await codeFor(new Response("", { status: 413 })), "ENVIO_MUY_PESADO");
    assert.equal(await codeFor(new Response("<html>504</html>", { status: 504 })), "UNAVAILABLE");
    assert.equal(await codeFor(new Response("<html></html>", { status: 400 })), "UNKNOWN");
    const sinEnviar = new Response(JSON.stringify({ error: "ACTIVACION_SIN_ENVIAR" }), { status: 409 });
    assert.equal(await codeFor(sinEnviar, () => resendActivationEmail({ nacionalidad: "V", cedula: "1", correo: "a@b.c" }, new AbortController().signal)), "ACTIVACION_SIN_ENVIAR");
  } finally { globalThis.fetch = originalFetch; }
});
