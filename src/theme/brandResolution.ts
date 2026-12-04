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

function matchesLaMundial(candidate: string): boolean {
  if (!candidate) return false;
  return (
    LA_MUNDIAL_EXACT_TOKENS.has(candidate)
    || candidate.includes("la mundial")
    || candidate.includes("la_mundial")
    || candidate.includes("la-mundial")
  );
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
  if (brandCandidates.some(matchesLaMundial)) {
    return "la-mundial";
  }

  const serviceCandidates = readServiceTypeCandidates(raw);
  if (serviceCandidates.some((candidate) => candidate === "tcp")) {
    return "la-mundial";
  }

  return "default";
}

export function parseStoredBrandId(value: unknown): BrandId {
  return value === "la-mundial" ? "la-mundial" : "default";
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
  if (queryBrand === "la-mundial" || queryBrand === "la_mundial" || queryBrand === "mundial") {
    return "la-mundial";
  }
  if (queryBrand === "default" || queryBrand === "impulsate") {
    return "default";
  }

  const normalizedEnv = normalizeToken(envPreview);
  if (normalizedEnv === "la-mundial" || normalizedEnv === "la_mundial" || normalizedEnv === "mundial") {
    return "la-mundial";
  }
  if (normalizedEnv === "default") return "default";

  return null;
}
