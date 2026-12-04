import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const { newBusinessHomeMocks } = await import(
  "../../src/features/home/data/newBusinessHomeMocks.ts"
);
const { parseNewBusinessHomeData } = await import(
  "../../src/features/home/newBusinessValidation.ts"
);
const { createNewBusinessHomeViewModel } = await import(
  "../../src/features/home/newBusinessViewModel.ts"
);
const {
  parseStoredBrandId,
  resolveBrandIdFromRawSummary,
  resolvePreviewBrandOverride,
} = await import("../../src/theme/brandResolution.ts");

test("resuelve la marca La Mundial de Seguros según empresa, marca o tipo de servicio TCP", () => {
  assert.equal(resolveBrandIdFromRawSummary({ companyCode: "LA_MUNDIAL" }), "la-mundial");
  assert.equal(resolveBrandIdFromRawSummary({ company: { name: "La Mundial de Seguros" } }), "la-mundial");
  assert.equal(resolveBrandIdFromRawSummary({ empresa: { nombre: "Seguros La Mundial C.A." } }), "la-mundial");
  assert.equal(resolveBrandIdFromRawSummary({ brand: "la-mundial" }), "la-mundial");
  assert.equal(resolveBrandIdFromRawSummary({ theme: "MUNDIAL" }), "la-mundial");
  assert.equal(resolveBrandIdFromRawSummary({ serviceType: "TCP" }), "la-mundial");
  assert.equal(resolveBrandIdFromRawSummary({ tipoServicio: "tcp" }), "la-mundial");

  assert.equal(resolveBrandIdFromRawSummary({ company: { name: "Banco Mundial" } }), "default");
  assert.equal(resolveBrandIdFromRawSummary({ companyCode: "IMPULSA" }), "default");
  assert.equal(resolveBrandIdFromRawSummary({ serviceType: "FINANCIAMIENTO" }), "default");
  assert.equal(resolveBrandIdFromRawSummary({}), "default");
  assert.equal(resolveBrandIdFromRawSummary(null), "default");
});

test("parseNewBusinessHomeData extrae brand sin romper contratos existentes", () => {
  const withoutBrand = parseNewBusinessHomeData(newBusinessHomeMocks.active);
  assert.ok(withoutBrand);
  assert.equal(withoutBrand.brand, undefined);

  const withLaMundial = parseNewBusinessHomeData({
    ...newBusinessHomeMocks.active,
    companyCode: "LA_MUNDIAL",
    serviceType: "TCP",
  });
  assert.ok(withLaMundial);
  assert.equal(withLaMundial.brand, "la-mundial");
});

test("preview override solo aplica fuera de producción y respeta reset", () => {
  assert.equal(resolvePreviewBrandOverride("?brand=la-mundial", undefined, "development"), "la-mundial");
  assert.equal(resolvePreviewBrandOverride("?brand=default", undefined, "development"), "default");
  assert.equal(resolvePreviewBrandOverride("?brand=reset", undefined, "development"), "reset");
  assert.equal(resolvePreviewBrandOverride("", "la-mundial", "development"), "la-mundial");
  assert.equal(resolvePreviewBrandOverride("?brand=la-mundial", "la-mundial", "production"), null);
  assert.equal(parseStoredBrandId("la-mundial"), "la-mundial");
  assert.equal(parseStoredBrandId("anything-else"), "default");
});

test("TCP (La Mundial) conserva Usar mi disponible con cuota en mora si la línea sigue activa", () => {
  const laMundialOverdue = {
    ...newBusinessHomeMocks.active,
    brand: "la-mundial",
    consumptions: [{ ...newBusinessHomeMocks.active.consumptions[0], status: "OVERDUE" }],
  };
  const viewModel = createNewBusinessHomeViewModel(laMundialOverdue);
  assert.equal(viewModel.balance.primaryAction, "useAvailable");
  assert.equal(viewModel.balance.primaryActionLabel, "Usar mi disponible");
  assert.equal(viewModel.notice?.tone, "danger");

  const suspended = createNewBusinessHomeViewModel({
    ...laMundialOverdue,
    balance: { ...laMundialOverdue.balance, status: "SUSPENDED" },
  });
  assert.equal(suspended.balance.primaryAction, "reportInstallment");
  assert.equal(suspended.balance.primaryActionLabel, "Ver mis cuotas");

  const defaultOverdue = createNewBusinessHomeViewModel({
    ...newBusinessHomeMocks.active,
    consumptions: [{ ...newBusinessHomeMocks.active.consumptions[0], status: "OVERDUE" }],
  });
  assert.equal(defaultOverdue.balance.primaryAction, "reportInstallment");
  assert.equal(defaultOverdue.balance.primaryActionLabel, "Pagar cuotas");
});
