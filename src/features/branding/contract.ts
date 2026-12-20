/**
 * Contrato de la personalización visual de una empresa (IMOV-664).
 * Core: GET /api/impulsate-movil/empresas/{empresaId}/personalizacion y .../logo.
 * Este módulo es seguro para el cliente: no importa nada del servidor.
 */

/** Personalización ya validada que la app puede aplicar. */
export type CompanyBranding = Readonly<{
  empresaId: string;
  /** Color de marca en `#RRGGBB` (mayúsculas) o null si Core no envía uno válido. */
  color: string | null;
  /** Iniciales para el respaldo del logo, siempre 1 o 2 caracteres. */
  initials: string;
  /** true cuando la empresa no tiene personalización y Core devolvió los valores por defecto. */
  isDefault: boolean;
  /** true cuando Core sirve un logo propio de la empresa en `/logo`. */
  hasLogo: boolean;
}>;

/** Personalización activa en el tema: la empresa sí personalizó color o logo. */
export type ActiveCompanyBranding = Readonly<{
  empresaId: string;
  name: string;
  color: string | null;
  initials: string;
  hasLogo: boolean;
}>;

export const COMPANY_LOGO_MAX_BYTES = 1024 * 1024;

/** Formatos raster permitidos. El SVG se rechaza: servido desde nuestro dominio podría ejecutar scripts. */
export const COMPANY_LOGO_CONTENT_TYPES: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

/** Comprueba que los primeros bytes correspondan al formato declarado (evita servir otra cosa como imagen). */
export function matchesImageSignature(bytes: Uint8Array, contentType: string): boolean {
  const startsWith = (signature: readonly number[], offset = 0) =>
    bytes.length >= offset + signature.length
    && signature.every((byte, index) => bytes[offset + index] === byte);

  if (contentType === "image/png") return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (contentType === "image/jpeg") return startsWith([0xff, 0xd8, 0xff]);
  if (contentType === "image/webp") {
    return startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8);
  }
  return false;
}

const UUID_PATTERN =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_COLOR_PATTERN = /^#?([0-9a-f]{6})$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isCompanyId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** Normaliza un color `#RRGGBB` (acepta sin `#` y en minúsculas); cualquier otro formato es null. */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = HEX_COLOR_PATTERN.exec(value.trim());
  return match ? `#${match[1].toUpperCase()}` : null;
}

/** Iniciales a partir del nombre de la empresa: primera letra de las dos primeras palabras. */
export function deriveInitials(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const initials = words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  return initials || "IM";
}

function normalizeInitials(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase();
  return cleaned || null;
}

/**
 * Valida la respuesta de Core. Ante cualquier dato inesperado devuelve una personalización
 * "por defecto": la app nunca falla por la marca, solo deja de personalizarse.
 */
export function parseCompanyBranding(raw: unknown, empresaId: string): CompanyBranding {
  if (!isRecord(raw) || (raw.empresaId !== undefined && raw.empresaId !== empresaId)) {
    return { empresaId, color: null, initials: "IM", isDefault: true, hasLogo: false };
  }

  const color = normalizeHexColor(raw.color);
  const hasLogo = raw.tieneLogoPropio === true;
  const isDefault = raw.esPorDefecto === true || (color === null && !hasLogo);

  return {
    empresaId,
    color,
    initials: normalizeInitials(raw.iniciales) ?? "IM",
    isDefault,
    hasLogo,
  };
}

/** Lectura defensiva del cuerpo del BFF (`{ branding }`) en el navegador. */
export function readBrandingResponse(raw: unknown, empresaId: string): CompanyBranding | null {
  if (!isRecord(raw) || !isRecord(raw.branding)) return null;
  const branding = raw.branding;
  if (branding.empresaId !== empresaId) return null;
  return {
    empresaId,
    color: normalizeHexColor(branding.color),
    initials: normalizeInitials(branding.initials) ?? "IM",
    isDefault: branding.isDefault === true,
    hasLogo: branding.hasLogo === true,
  };
}

/** Convierte la personalización de Core en la capa que aplica el tema, o null si no hay nada propio. */
export function toActiveCompanyBranding(
  branding: CompanyBranding | null,
  companyName: string,
): ActiveCompanyBranding | null {
  if (!branding || branding.isDefault) return null;
  if (branding.color === null && !branding.hasLogo) return null;
  const name = companyName.trim() || "Impúlsate";
  return {
    empresaId: branding.empresaId,
    name,
    color: branding.color,
    initials: branding.initials === "IM" ? deriveInitials(name) : branding.initials,
    hasLogo: branding.hasLogo,
  };
}

/** Valida lo guardado en localStorage antes de pintar con ello. */
export function parseStoredCompanyBranding(value: unknown): ActiveCompanyBranding | null {
  if (typeof value !== "string" || !value) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return null;
  }
  if (!isRecord(raw) || !isCompanyId(raw.empresaId)) return null;
  const color = normalizeHexColor(raw.color);
  const hasLogo = raw.hasLogo === true;
  if (color === null && !hasLogo) return null;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : "Impúlsate";
  return {
    empresaId: raw.empresaId,
    name,
    color,
    initials: normalizeInitials(raw.initials) ?? deriveInitials(name),
    hasLogo,
  };
}

export function companyLogoPath(empresaId: string): string {
  return `/api/branding/${encodeURIComponent(empresaId)}/logo`;
}
