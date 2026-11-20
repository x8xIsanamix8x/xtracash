import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// El texto de los términos ya no vive en la app: lo entrega Core (spec 020, D-09) y la huella del documento aprobado
// (2026-07) la verifica Core. Aquí se comprueba que el registro y la activación lo piden y lo pintan con su formato.
const read = (path) => readFile(new URL(`../../src/${path}`, import.meta.url), "utf8");

test("el registro muestra la aceptación obligatoria y abre los términos de Core desde su enlace", async () => {
  const [confirmationStep, remote, termsContent] = await Promise.all([
    read("features/auth/registration/components/ConfirmationStep.tsx"),
    read("features/auth/registration/components/RemoteTermsAndConditions.tsx"),
    read("features/auth/registration/components/TermsAndConditionsContent.tsx"),
  ]);

  assert.match(confirmationStep, /required/);
  assert.match(confirmationStep, /Acepto los\{" "\}/);
  assert.match(confirmationStep, />\s*términos y condiciones\s*</);
  assert.match(confirmationStep, /onClick=\{\(\) => setIsTermsOpen\(true\)\}/);
  assert.match(confirmationStep, /<RemoteTermsAndConditions \/>/);
  assert.doesNotMatch(confirmationStep, /pendientes de publicación por Producto y Legal/);

  assert.match(remote, /fetchPublicTerms\(/);
  assert.match(remote, /<TermsAndConditionsContent text=\{state\.text\} \/>/);
  assert.match(remote, /Reintentar/);

  assert.match(termsContent, /termsLines\(text\)/);
  assert.match(termsContent, /whiteSpace: "pre-wrap"/);
  assert.match(termsContent, /line\.startsWith\("MÓDULO "\)/);
  assert.match(termsContent, /line\.startsWith\("ARTÍCULO "\)/);
  assert.match(termsContent, /line\.startsWith\("•"\)/);
  assert.match(termsContent, /line === "ACEPTACIÓN FINAL"/);
});

test("la activación de precargados muestra los mismos términos de Core", async () => {
  const activation = await read("features/preloaded-activation/PreloadedActivationView.tsx");
  assert.match(activation, /<RemoteTermsAndConditions \/>/);
  assert.doesNotMatch(activation, /TERMS_AND_CONDITIONS/);
});
