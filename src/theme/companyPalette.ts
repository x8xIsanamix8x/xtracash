import type { ActiveCompanyBranding } from "@/features/branding/contract";

import { brandThemes, type BrandId, type BrandPalette, type BrandThemeConfig } from "./brands";

/**
 * Genera la paleta completa de la app a partir del único color que la empresa carga en el
 * backoffice (IMOV-664). Los tonos de marca se derivan del color; los neutros, estados y
 * textos se conservan del tema base. Cada derivado garantiza contraste WCAG con blanco.
 */

type Rgb = readonly [number, number, number];

const WHITE = "#FFFFFF";
const DARK_TEXT = "#141414";

function hexToRgb(hex: string): Rgb {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b]
    .map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** Mezcla `from` hacia `to` en la proporción `amount` (0 = from, 1 = to). */
export function mixHex(from: string, to: string, amount: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return rgbToHex([
    a[0] + (b[0] - a[0]) * amount,
    a[1] + (b[1] - a[1]) * amount,
    a[2] + (b[2] - a[2]) * amount,
  ]);
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Oscurece el color lo mínimo necesario para alcanzar `ratio` de contraste contra blanco. */
export function darkenToContrast(hex: string, ratio: number): string {
  if (contrastRatio(hex, WHITE) >= ratio) return hex;
  for (let step = 1; step <= 50; step += 1) {
    const candidate = mixHex(hex, "#000000", step * 0.02);
    if (contrastRatio(candidate, WHITE) >= ratio) return candidate;
  }
  return "#000000";
}

/** Texto legible sobre un fondo: blanco si alcanza AA, si no el que más contraste dé. */
export function readableTextOn(background: string): string {
  const onWhite = contrastRatio(background, WHITE);
  if (onWhite >= 4.5) return WHITE;
  return onWhite >= contrastRatio(background, DARK_TEXT) ? WHITE : DARK_TEXT;
}

export function createCompanyPalette(color: string, base: BrandPalette = brandThemes.default.color): BrandPalette {
  // Rellenos de botones, íconos y textos destacados: mínimo 3:1 sobre blanco (WCAG 1.4.11).
  const primary = darkenToContrast(color, 3);
  // Tarjeta de saldo con texto blanco encima: mínimo AA (4.5:1).
  const availableCard = darkenToContrast(color, 4.5);
  const navy = darkenToContrast(color, 12);
  const brandDeep = darkenToContrast(color, 15);
  const violet = darkenToContrast(color, 7);
  const onPrimary = readableTextOn(primary);

  return {
    ...base,
    navy,
    availableCard,
    primary,
    installmentsPrimary: primary,
    brandDeep,
    violet,
    orange: primary,
    accent: primary,
    brandLogo: primary,
    ctaBg: primary,
    ctaHoverBg: mixHex(primary, "#000000", 0.12),
    greetingHighlight: primary,
    surfaceTint: mixHex(color, WHITE, 0.92),
    lavender: mixHex(color, WHITE, 0.65),
    lavenderAlt: mixHex(color, WHITE, 0.8),
    focus: primary,
    onPrimary,
    calendarBlue: primary,
    calendarSelectedBlue: navy,
  };
}

/**
 * Tema efectivo: el de la marca de negocio (`brandId`) con la capa de la empresa encima.
 * La personalización solo cambia color, logo y nombre visible; tipografía, radios y la
 * lógica de negocio atada al `brandId` (p. ej. La Mundial TCP) no cambian.
 */
export function resolveBrandTheme(
  brandId: BrandId,
  company: ActiveCompanyBranding | null,
): BrandThemeConfig {
  const base = brandThemes[brandId] ?? brandThemes.default;
  if (!company) return base;
  return {
    ...base,
    logo: { ...base.logo, alt: company.name, appName: company.name },
    color: company.color ? createCompanyPalette(company.color, base.color) : base.color,
  };
}
