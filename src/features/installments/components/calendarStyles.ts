import { alpha } from "@mui/material/styles";

import { brandThemes, type BrandThemeConfig } from "@/theme/brands";

import type { CalendarStatus } from "../calendar";

export type CalendarStatusStyle = Readonly<{
  fill: string;
  text: string;
  ring: string;
  chipBg: string;
  chipText: string;
  /** Puntos de "varias cuotas" sobre el círculo (Figma: un tono del color del estado). */
  dot: string;
  dashed?: boolean;
}>;

/** SPEC-10: azul del día seleccionado y de los botones (Figma `mis_cuotas_v2`). */
export const calendarBlue = "#2751E6";

export function createCalendarColors(
  brand: BrandThemeConfig = brandThemes.default,
): Readonly<Record<CalendarStatus, CalendarStatusStyle>> {
  const { color } = brand;
  const primary = color.calendarBlue;

  return {
    next: { fill: "#FFCC00", text: color.navy, ring: "#F2B300", chipBg: "#FFCC00", chipText: color.navy, dot: "#050F2A" },
    partial: {
      fill: alpha(primary, 0.16),
      text: color.navy,
      ring: primary,
      chipBg: alpha(primary, 0.16),
      chipText: color.navy,
      dot: primary,
    },
    pending: { fill: "#D9D9D9", text: color.navy, ring: "#B9B9B9", chipBg: "#E4E4E4", chipText: color.navy, dot: "#8C8C8C" },
    paid: { fill: "#B0EDCC", text: color.navy, ring: "#5ED9A0", chipBg: "#B0EDCC", chipText: "#0B5D3B", dot: "#2EA064" },
    overdue: { fill: alpha(color.danger, 0.2), text: color.danger, ring: color.danger, chipBg: alpha(color.danger, 0.14), chipText: color.danger, dot: color.danger },
    late: { fill: alpha(color.danger, 0.2), text: color.danger, ring: color.danger, chipBg: alpha(color.danger, 0.14), chipText: color.danger, dot: color.danger },
    review: { fill: "#EDEDED", text: color.navy, ring: "#9E9E9E", chipBg: "#EDEDED", chipText: color.neutral, dot: "#8C8C8C", dashed: true },
  };
}
