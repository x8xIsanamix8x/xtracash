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
const { parseWalletLines } = await import(
  "../../src/features/home/walletLines.ts"
);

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
  assert.equal(parseStoredBrandId("caja-de-ahorro"), "caja-de-ahorro");
  assert.equal(parseStoredBrandId("bovem-capital"), "bovem-capital");
  assert.equal(parseStoredBrandId("anything-else"), "default");
});

test("resuelve las marcas Caja de Ahorro y Bovem Capital en resumen y preview", () => {
  assert.equal(resolveBrandIdFromRawSummary({ companyCode: "CAJA_DE_AHORRO" }), "caja-de-ahorro");
  assert.equal(resolveBrandIdFromRawSummary({ empresa: { nombre: "Caja de Ahorro Empleados" } }), "caja-de-ahorro");
  assert.equal(resolveBrandIdFromRawSummary({ companyCode: "BOVEM_CAPITAL" }), "bovem-capital");
  assert.equal(resolveBrandIdFromRawSummary({ company: { name: "Bovem Capital C.A." } }), "bovem-capital");
  assert.equal(resolveBrandIdFromRawSummary({ brand: "bovem" }), "bovem-capital");

  assert.equal(resolvePreviewBrandOverride("?brand=caja-de-ahorro", undefined, "development"), "caja-de-ahorro");
  assert.equal(resolvePreviewBrandOverride("?brand=bovem-capital", undefined, "development"), "bovem-capital");
  assert.equal(resolvePreviewBrandOverride("?brand=bovem", undefined, "development"), "bovem-capital");
  assert.equal(resolvePreviewBrandOverride("", "caja-de-ahorro", "development"), "caja-de-ahorro");
  assert.equal(resolvePreviewBrandOverride("?brand=bovem-capital", "bovem-capital", "production"), null);
});

test("resuelve VIVCA por código o nombre con normalización y sin coincidencias parciales", () => {
  assert.equal(resolveBrandIdFromRawSummary({ empresa: { codigo: "VIVCA" } }), "vivca");
  assert.equal(resolveBrandIdFromRawSummary({ empresa: { nombre: "VIVCA C.A." } }), "vivca");
  assert.equal(resolveBrandIdFromRawSummary({ companyName: "  VíVcÁ c.a.  " }), "vivca");
  assert.equal(resolveBrandIdFromRawSummary({ brand: "vivca" }), "vivca");
  assert.equal(resolveBrandIdFromRawSummary({ companyCode: "VIVCASH" }), "default");
  assert.equal(resolveBrandIdFromRawSummary({ companyName: "AVIVCA C.A." }), "default");
  assert.equal(resolveBrandIdFromRawSummary({ companyName: "VIVCAÑ C.A." }), "default");
});

test("una empresa TCP nombrada conserva su identidad y VIVCA usa su tema", () => {
  assert.equal(resolveBrandIdFromRawSummary({
    empresa: { codigo: "EMPRESA_NUEVA", nombre: "Empresa Nueva", tipoServicio: "TCP" },
  }), "default");
  assert.equal(resolveBrandIdFromRawSummary({
    empresa: { codigo: "VIVCA", nombre: "VIVCA C.A.", tipoServicio: "TCP" },
  }), "vivca");
});

test("VIVCA se persiste y admite preview solo fuera de producción", () => {
  assert.equal(parseStoredBrandId("vivca"), "vivca");
  assert.equal(resolvePreviewBrandOverride("?brand=vivca", undefined, "development"), "vivca");
  assert.equal(resolvePreviewBrandOverride("?brand=V%C3%8DVCA", undefined, "test"), "vivca");
  assert.equal(resolvePreviewBrandOverride("", "VIVCA", "development"), "vivca");
  assert.equal(resolvePreviewBrandOverride("?brand=vivca", "vivca", "production"), null);
  assert.equal(resolvePreviewBrandOverride("?brand=vivcash", undefined, "development"), null);
});

test("resumen y líneas de billetera propagan el tema VIVCA", () => {
  const summary = parseNewBusinessHomeData({
    ...newBusinessHomeMocks.active,
    empresa: { codigo: "VIVCA", nombre: "VIVCA C.A." },
  });
  assert.ok(summary);
  assert.equal(summary.brand, "vivca");

  const lines = parseWalletLines({
    lineas: [{
      lineaId: "line-vivca",
      empresa: { codigo: "VIVCA", nombre: "VIVCA C.A.", tipoServicio: "TCP" },
    }],
  });
  assert.ok(lines);
  assert.equal(lines[0].brandId, "vivca");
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

test("parseWalletLines parsea múltiples empresas y resuelve cada marca correctamente", () => {
  assert.equal(parseWalletLines(null), null);
  assert.equal(parseWalletLines({}), null);

  const parsed = parseWalletLines({
    lineas: [
      {
        lineaId: "line-1",
        numeroTarjeta: "400001001",
        empresa: {
          id: "emp-1",
          codigo: "IMPULSA",
          nombre: "Impúlsate Corp",
          tipoServicio: "FINANCIAMIENTO",
          logoUrl: null,
        },
        limite: { bs: 50000, usd: 500 },
        disponible: { bs: 32410, usd: 324.1 },
        usado: { bs: 17590, usd: 175.9 },
        estado: "BLOQUEADA",
        estadoPago: "BLOQUEADA",
        pagoMinimo: { bs: 5863.33, usd: 58.63 },
        pagoTotal: { bs: 17590, usd: 175.9 },
        fechaLimite: "2026-12-05",
      },
      {
        lineaId: "line-2",
        numeroTarjeta: "400002002",
        empresa: {
          id: "emp-2",
          codigo: "CAJA_DE_AHORRO",
          nombre: "Caja de Ahorro",
          tipoServicio: "FINANCIAMIENTO",
          logoUrl: null,
        },
        limite: { bs: 85000, usd: 850 },
        disponible: { bs: 85000, usd: 850 },
        usado: { bs: 0, usd: 0 },
        estado: "ACTIVA",
        estadoPago: "AL_DIA",
        pagoMinimo: { bs: 0, usd: 0 },
        pagoTotal: { bs: 0, usd: 0 },
        fechaLimite: null,
      },
      {
        lineaId: "line-3",
        numeroTarjeta: "400003003",
        empresa: {
          id: "emp-3",
          codigo: "BOVEM_CAPITAL",
          nombre: "Bovem Capital",
          tipoServicio: "FINANCIAMIENTO",
          logoUrl: null,
        },
        limite: { bs: 43693.35, usd: 436.93 },
        disponible: { bs: 30981.51, usd: 309.82 },
        usado: { bs: 12711.84, usd: 127.12 },
        estado: "ACTIVA",
        estadoPago: "PENDIENTE_PAGO",
        pagoMinimo: { bs: 12711.84, usd: 127.12 },
        pagoTotal: { bs: 12711.84, usd: 127.12 },
        fechaLimite: "2026-12-15",
      },
      {
        lineaId: "line-4",
        numeroTarjeta: "400004004",
        empresa: {
          id: "emp-4",
          codigo: "LA_MUNDIAL",
          nombre: "La Mundial de Seguros",
          tipoServicio: "TCP",
          logoUrl: null,
        },
        limite: { bs: 20000, usd: 200 },
        disponible: { bs: 20000, usd: 200 },
        usado: { bs: 0, usd: 0 },
        estado: "ACTIVA",
        estadoPago: "AL_DIA",
        pagoMinimo: { bs: 0, usd: 0 },
        pagoTotal: { bs: 0, usd: 0 },
        fechaLimite: null,
      },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].brandId, "default");
  assert.equal(parsed[0].estadoPago, "BLOQUEADA");
  assert.equal(parsed[1].brandId, "caja-de-ahorro");
  assert.equal(parsed[2].brandId, "bovem-capital");
  assert.equal(parsed[3].brandId, "la-mundial");
});
