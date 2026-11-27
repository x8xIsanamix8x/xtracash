import { alpha } from "@mui/material/styles";

import { homeVisualTokens } from "@/features/home/homeVisualTokens";

import type { CalendarStatus } from "../calendar";

const { color } = homeVisualTokens;

/** SPEC-10: azul del día seleccionado y de los botones (Figma `mis_cuotas_v2`). */
export const calendarBlue = "#2751E6";

/** Colores por estado: círculo del día, bloque de fecha de la tarjeta y etiqueta (D-1, D-2). */
export const calendarColors: Readonly<Record<CalendarStatus, Readonly<{
  fill: string;
  text: string;
  ring: string;
  chipBg: string;
  chipText: string;
  dashed?: boolean;
}>>> = {
  next: { fill: "#FFCD3C", text: color.navy, ring: "#F2B300", chipBg: "#FFCD3C", chipText: color.navy },
  pending: { fill: "#DADADA", text: color.navy, ring: "#B9B9B9", chipBg: "#E4E4E4", chipText: color.navy },
  paid: { fill: "#B6F2D4", text: color.navy, ring: "#5ED9A0", chipBg: "#B6F2D4", chipText: "#0B5D3B" },
  overdue: { fill: alpha(color.danger, 0.2), text: color.danger, ring: color.danger, chipBg: alpha(color.danger, 0.14), chipText: color.danger },
  late: { fill: alpha(color.danger, 0.2), text: color.danger, ring: color.danger, chipBg: alpha(color.danger, 0.14), chipText: color.danger },
  review: { fill: "#EDEDED", text: color.navy, ring: "#9E9E9E", chipBg: "#EDEDED", chipText: color.neutral, dashed: true },
};
