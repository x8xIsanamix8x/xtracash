import { normalizeHexColor, type ActiveCompanyBranding } from "@/features/branding/contract";

import type { BrandId } from "./brands";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeToken(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const LA_MUNDIAL_EXACT_TOKENS = new Set([
  "la-mundial",
  "la_mundial",
  "lamundial",
  "la mundial",
  "mundial",
]);

const CAJA_DE_AHORRO_EXACT_TOKENS = new Set([
  "caja-de-ahorro",
  "caja_de_ahorro",
  "cajadeahorro",
  "caja de ahorro",
  "caja-ahorro",
  "caja_ahorro",
  "cajaahorro",
  "caja ahorro",
]);

const BOVEM_CAPITAL_EXACT_TOKENS = new Set([
  "bovem-capital",
  "bovem_capital",
  "bovemcapital",
  "bovem capital",
  "bovem",
]);

function matchesLaMundial(candidate: string): boolean {
  if (!candidate) return false;
  return (
    LA_MUNDIAL_EXACT_TOKENS.has(candidate)
    || candidate.includes("la mundial")
    || candidate.includes("la_mundial")
    || candidate.includes("la-mundial")
  );
}

function matchesCajaDeAhorro(candidate: string): boolean {
  if (!candidate) return false;
  return (
    CAJA_DE_AHORRO_EXACT_TOKENS.has(candidate)
    || candidate.includes("caja de ahorro")
    || candidate.includes("caja_de_ahorro")
    || candidate.includes("caja-de-ahorro")
    || candidate.includes("caja ahorro")
  );
}

function matchesBovemCapital(candidate: string): boolean {
  if (!candidate) return false;
  return (
    BOVEM_CAPITAL_EXACT_TOKENS.has(candidate)
    || candidate.includes("bovem")
  );
}

function matchesVivca(candidate: string): boolean {
  return /(?:^|[^\p{L}\p{N}])vivca(?:$|[^\p{L}\p{N}])/u.test(candidate);
}

function readCandidateStrings(raw: Record<string, unknown>): string[] {
  const company = isRecord(raw.company) ? raw.company : null;
  const empresa = isRecord(raw.empresa) ? raw.empresa : null;

  return [
    raw.brand,
    raw.theme,
    raw.companyCode,
    raw.companyName,
    raw.empresaCodigo,
    raw.empresaNombre,
    company?.code,
    company?.name,
    company?.brand,
    company?.theme,
    empresa?.codigo,
    empresa?.nombre,
    empresa?.marca,
    empresa?.tema,
  ]
    .map(normalizeToken)
    .filter(Boolean);
}

function readServiceTypeCandidates(raw: Record<string, unknown>): string[] {
  const company = isRecord(raw.company) ? raw.company : null;
  const empresa = isRecord(raw.empresa) ? raw.empresa : null;

  return [
    raw.serviceType,
    raw.tipoServicio,
    raw.productType,
    raw.producto,
    company?.serviceType,
    empresa?.tipoServicio,
  ]
    .map(normalizeToken)
    .filter(Boolean);
}

/**
 * Resuelve la marca activa a partir de la respuesta de `/resumen`.
 * Es tolerante a los posibles nombres de campo que exponga backend mientras se unifica el contrato.
 */
export function resolveBrandIdFromRawSummary(raw: unknown): BrandId {
  if (!isRecord(raw)) return "default";

  const brandCandidates = readCandidateStrings(raw);
  if (brandCandidates.some(matchesCajaDeAhorro)) {
    return "caja-de-ahorro";
  }
  if (brandCandidates.some(matchesBovemCapital)) {
    return "bovem-capital";
  }
  if (brandCandidates.some(matchesLaMundial)) {
    return "la-mundial";
  }
  if (brandCandidates.some(matchesVivca)) {
    return "vivca";
  }

  // Solo si el payload no trae identidad de empresa (respuestas legacy de /resumen),
  // inferimos La Mundial por tipoServicio TCP. Una empresa TCP nueva con nombre propio
  // sin tema personalizado usa el tema base ("default") y nunca hereda el logo de La Mundial.
  if (brandCandidates.length === 0) {
    const serviceCandidates = readServiceTypeCandidates(raw);
    if (serviceCandidates.some((candidate) => candidate === "tcp")) {
      return "la-mundial";
    }
  }

  return "default";
}

export function parseStoredBrandId(value: unknown): BrandId {
  if (
    value === "la-mundial"
    || value === "caja-de-ahorro"
    || value === "bovem-capital"
    || value === "vivca"
  ) {
    return value;
  }
  return "default";
}

function parsePreviewToken(token: string): BrandId | null {
  if (!token) return null;
  if (matchesCajaDeAhorro(token)) return "caja-de-ahorro";
  if (matchesBovemCapital(token)) return "bovem-capital";
  if (matchesLaMundial(token)) return "la-mundial";
  if (matchesVivca(token)) return "vivca";
  if (token === "default" || token === "impulsate") return "default";
  return null;
}

export function resolvePreviewBrandOverride(
  search: string,
  envPreview?: string,
  nodeEnv = process.env.NODE_ENV,
): BrandId | "reset" | null {
  if (nodeEnv === "production") return null;

  const params = new URLSearchParams(search);
  const queryBrand = normalizeToken(params.get("brand"));
  if (queryBrand === "reset" || queryBrand === "clear") return "reset";
  const fromQuery = parsePreviewToken(queryBrand);
  if (fromQuery) return fromQuery;

  const fromEnv = parsePreviewToken(normalizeToken(envPreview));
  if (fromEnv) return fromEnv;

  return null;
}

/** Empresa ficticia para la vista previa local de la personalización (sin backoffice). */
export const PREVIEW_COMPANY_ID = "00000000-0000-4000-8000-000000000664";

/**
 * Vista previa local de la personalización de empresa (IMOV-664): `?branding=0F766E` pinta la app
 * con ese color y `?branding=reset` la quita. Bloqueada en producción.
 */
export function resolvePreviewCompanyBranding(
  search: string,
  nodeEnv = process.env.NODE_ENV,
): ActiveCompanyBranding | "reset" | null {
  if (nodeEnv === "production") return null;
  const value = new URLSearchParams(search).get("branding");
  if (value === null) return null;
  const token = value.trim().toLowerCase();
  if (token === "reset" || token === "clear") return "reset";
  const color = normalizeHexColor(value);
  if (!color) return null;
  return {
    empresaId: PREVIEW_COMPANY_ID,
    name: "Empresa de prueba",
    color,
    initials: "EP",
    hasLogo: false,
  };
}
