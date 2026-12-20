import "../auth/support/server-loader.mjs";
import assert from "node:assert/strict";
import test from "node:test";

const {
  deriveInitials,
  matchesImageSignature,
  normalizeHexColor,
  parseCompanyBranding,
  parseStoredCompanyBranding,
  readBrandingResponse,
  toActiveCompanyBranding,
} = await import("../../src/features/branding/contract.ts");
const { CoreBrandingError, getCompanyBrandingFromCore, getCompanyLogoFromCore } = await import(
  "../../src/features/branding/server/coreBranding.ts"
);
const { contrastRatio, createCompanyPalette, resolveBrandTheme } = await import(
  "../../src/theme/companyPalette.ts"
);
const { resolvePreviewCompanyBranding } = await import("../../src/theme/brandResolution.ts");
const { brandThemes } = await import("../../src/theme/brands.ts");

const empresaId = "8f1c6a52-4b1e-4d2f-9a07-3c5e1b9d0a44";
const customBody = {
  empresaId,
  color: "#0f766e",
  logoUrl: `/api/impulsate-movil/empresas/${empresaId}/logo`,
  iniciales: "ta",
  esPorDefecto: false,
  tieneLogoPropio: true,
};
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

async function withCore(handler, run) {
  const originalFetch = globalThis.fetch;
  const originalCoreApiUrl = process.env.CORE_API_URL;
  const calls = [];
  process.env.CORE_API_URL = "https://core.example.test";
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init);
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCoreApiUrl === undefined) delete process.env.CORE_API_URL;
    else process.env.CORE_API_URL = originalCoreApiUrl;
  }
}

test("normaliza colores #RRGGBB y rechaza cualquier otro formato", () => {
  assert.equal(normalizeHexColor("#0f766e"), "#0F766E");
  assert.equal(normalizeHexColor("0F766E"), "#0F766E");
  assert.equal(normalizeHexColor(" #0F766E "), "#0F766E");
  for (const invalid of ["#FFF", "#GGGGGG", "rgb(0,0,0)", "#0F766E80", "", null, 123]) {
    assert.equal(normalizeHexColor(invalid), null, String(invalid));
  }
});

test("lee la personalización propia de Core con color, logo e iniciales", () => {
  assert.deepEqual(parseCompanyBranding(customBody, empresaId), {
    empresaId,
    color: "#0F766E",
    initials: "TA",
    isDefault: false,
    hasLogo: true,
  });
});

test("sin personalización, datos inválidos o de otra empresa, queda por defecto", () => {
  const defaults = parseCompanyBranding({ ...customBody, esPorDefecto: true }, empresaId);
  assert.equal(defaults.isDefault, true);
  assert.equal(toActiveCompanyBranding(defaults, "Transportes Andinos"), null);

  assert.equal(parseCompanyBranding(null, empresaId).isDefault, true);
  assert.equal(parseCompanyBranding({ ...customBody, empresaId: "otra" }, empresaId).isDefault, true);
  // Sin color válido ni logo propio no hay nada que aplicar.
  const empty = parseCompanyBranding({ ...customBody, color: "azul", tieneLogoPropio: false }, empresaId);
  assert.equal(empty.isDefault, true);
});

test("solo color o solo logo también personalizan", () => {
  const colorOnly = parseCompanyBranding({ ...customBody, tieneLogoPropio: false }, empresaId);
  assert.deepEqual(toActiveCompanyBranding(colorOnly, "Transportes Andinos"), {
    empresaId,
    name: "Transportes Andinos",
    color: "#0F766E",
    initials: "TA",
    hasLogo: false,
  });
  const logoOnly = parseCompanyBranding({ ...customBody, color: null, iniciales: "" }, empresaId);
  const active = toActiveCompanyBranding(logoOnly, "Repuestos del Centro");
  assert.equal(active?.color, null);
  assert.equal(active?.hasLogo, true);
  assert.equal(active?.initials, "RD");
});

test("deriva iniciales del nombre sin tildes ni símbolos", () => {
  assert.equal(deriveInitials("Óptica Ávila"), "OA");
  assert.equal(deriveInitials("  farmacia  "), "F");
  assert.equal(deriveInitials("***"), "IM");
});

test("lee la respuesta del BFF solo si es de la empresa pedida", () => {
  const branding = { empresaId, color: "#0f766e", initials: "TA", isDefault: false, hasLogo: false };
  assert.equal(readBrandingResponse({ branding }, empresaId)?.color, "#0F766E");
  assert.equal(readBrandingResponse({ branding: { ...branding, empresaId: "x" } }, empresaId), null);
  assert.equal(readBrandingResponse({ error: "upstream_error" }, empresaId), null);
});

test("valida lo guardado en localStorage antes de pintar", () => {
  const stored = JSON.stringify({ empresaId, name: "Transportes Andinos", color: "#0f766e", initials: "TA", hasLogo: false });
  assert.equal(parseStoredCompanyBranding(stored)?.color, "#0F766E");
  assert.equal(parseStoredCompanyBranding("{roto"), null);
  assert.equal(parseStoredCompanyBranding(JSON.stringify({ empresaId: "x", color: "#0F766E" })), null);
  assert.equal(parseStoredCompanyBranding(JSON.stringify({ empresaId, color: "malo", hasLogo: false })), null);
});

test("la paleta generada mantiene el contraste con cualquier color", () => {
  const samples = ["#FFFFFF", "#FFF200", "#F5F5F5", "#00ACC1", "#0F766E", "#E11D48", "#7C3AED", "#000000", "#808080", "#FF7800"];
  for (const color of samples) {
    const palette = createCompanyPalette(color);
    assert.ok(contrastRatio(palette.primary, "#FFFFFF") >= 3, `${color} primary`);
    assert.ok(contrastRatio(palette.availableCard, "#FFFFFF") >= 4.5, `${color} tarjeta`);
    assert.ok(contrastRatio(palette.navy, "#FFFFFF") >= 12, `${color} navy`);
    assert.ok(contrastRatio(palette.primary, palette.onPrimary) >= 3, `${color} texto sobre botón`);
    // Neutros y estados se conservan del tema base.
    assert.equal(palette.text, brandThemes.default.color.text);
    assert.equal(palette.danger, brandThemes.default.color.danger);
  }
  // Un color que ya cumple no se altera.
  assert.equal(createCompanyPalette("#0F766E").primary, "#0F766E");
});

test("la personalización cambia color y nombre, pero no la marca de negocio ni la tipografía", () => {
  const company = { empresaId, name: "Transportes Andinos", color: "#0F766E", initials: "TA", hasLogo: false };
  const theme = resolveBrandTheme("la-mundial", company);
  assert.equal(theme.id, "la-mundial");
  assert.equal(theme.fontFamily, brandThemes["la-mundial"].fontFamily);
  assert.equal(theme.color.primary, "#0F766E");
  assert.equal(theme.logo.appName, "Transportes Andinos");
  // Solo logo: conserva la paleta de la marca base.
  const logoOnly = resolveBrandTheme("default", { ...company, color: null, hasLogo: true });
  assert.equal(logoOnly.color.primary, brandThemes.default.color.primary);
  assert.equal(resolveBrandTheme("default", null), brandThemes.default);
});

test("la vista previa ?branding= solo existe fuera de producción", () => {
  assert.equal(resolvePreviewCompanyBranding("?branding=0f766e", "development")?.color, "#0F766E");
  assert.equal(resolvePreviewCompanyBranding("?branding=reset", "development"), "reset");
  assert.equal(resolvePreviewCompanyBranding("?branding=azul", "development"), null);
  assert.equal(resolvePreviewCompanyBranding("?branding=0f766e", "production"), null);
});

test("reconoce la firma real de PNG, JPEG y WEBP", () => {
  assert.equal(matchesImageSignature(png, "image/png"), true);
  assert.equal(matchesImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"), true);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(matchesImageSignature(webp, "image/webp"), true);
  assert.equal(matchesImageSignature(new TextEncoder().encode("<svg onload=alert(1)>"), "image/png"), false);
  assert.equal(matchesImageSignature(png, "image/svg+xml"), false);
});

test("consulta la personalización a Core con el token y revisa el estado antes del cuerpo", async () => {
  await withCore(() => Response.json(customBody), async (calls) => {
    const branding = await getCompanyBrandingFromCore("token-1", empresaId, AbortSignal.timeout(1000));
    assert.equal(branding.color, "#0F766E");
    assert.equal(calls[0].url, `https://core.example.test/api/impulsate-movil/empresas/${empresaId}/personalizacion`);
    assert.equal(calls[0].init.headers.Authorization, "Bearer token-1");
  });
  await withCore(() => new Response(null, { status: 401 }), async () => {
    await assert.rejects(
      getCompanyBrandingFromCore("token-1", empresaId, AbortSignal.timeout(1000)),
      (error) => error instanceof CoreBrandingError && error.type === "http" && error.status === 401,
    );
  });
});

test("el logo solo pasa si es PNG, JPEG o WEBP reales y dentro del tope", async () => {
  await withCore(() => new Response(png, { headers: { "content-type": "image/png" } }), async () => {
    const logo = await getCompanyLogoFromCore("token", empresaId, AbortSignal.timeout(1000));
    assert.equal(logo.contentType, "image/png");
    assert.equal(logo.bytes.byteLength, png.byteLength);
  });

  const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
  await withCore(() => new Response(svg, { headers: { "content-type": "image/svg+xml" } }), async () => {
    await assert.rejects(
      getCompanyLogoFromCore("token", empresaId, AbortSignal.timeout(1000)),
      (error) => error instanceof CoreBrandingError && error.type === "protocol",
    );
  });

  await withCore(() => new Response(svg, { headers: { "content-type": "image/png" } }), async () => {
    await assert.rejects(
      getCompanyLogoFromCore("token", empresaId, AbortSignal.timeout(1000)),
      (error) => error instanceof CoreBrandingError && error.type === "protocol",
    );
  });

  const big = new Uint8Array(1024 * 1024 + 1);
  big.set(png);
  await withCore(() => new Response(big, { headers: { "content-type": "image/png" } }), async () => {
    await assert.rejects(
      getCompanyLogoFromCore("token", empresaId, AbortSignal.timeout(1000)),
      (error) => error instanceof CoreBrandingError && error.type === "too_large",
    );
  });
});
