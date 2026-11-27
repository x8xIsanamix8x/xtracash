import { alpha } from "@mui/material/styles";

import { homeVisualTokens } from "@/features/home/homeVisualTokens";

import type { CalendarStatus } from "../calendar";

const { color } = homeVisualTokens;

/** SPEC-10: azul del día seleccionado y de los botones (Figma `mis_cuotas_v2`). */
export const calendarBlue = "#2751E6";

/** Azul del día y del mes seleccionados en el calendario (Figma `mis_cuotas_v2`, celda "Selected"). */
export const calendarSelectedBlue = "#184BD3";

/** Colores por estado: círculo del día, bloque de fecha de la tarjeta y etiqueta (D-1, D-2). Próxima, pendiente y pagada: los de Figma `mis_cuotas_v2`. */
export const calendarColors: Readonly<Record<CalendarStatus, Readonly<{
  fill: string;
  text: string;
  ring: string;
  chipBg: string;
  chipText: string;
  /** Puntos de "varias cuotas" sobre el círculo (Figma: un tono del color del estado). */
  dot: string;
  dashed?: boolean;
}>>> = {
  next: { fill: "#FFCC00", text: color.navy, ring: "#F2B300", chipBg: "#FFCC00", chipText: color.navy, dot: "#050F2A" },
  pending: { fill: "#D9D9D9", text: color.navy, ring: "#B9B9B9", chipBg: "#E4E4E4", chipText: color.navy, dot: "#8C8C8C" },
  paid: { fill: "#B0EDCC", text: color.navy, ring: "#5ED9A0", chipBg: "#B0EDCC", chipText: "#0B5D3B", dot: "#2EA064" },
  overdue: { fill: alpha(color.danger, 0.2), text: color.danger, ring: color.danger, chipBg: alpha(color.danger, 0.14), chipText: color.danger, dot: color.danger },
  late: { fill: alpha(color.danger, 0.2), text: color.danger, ring: color.danger, chipBg: alpha(color.danger, 0.14), chipText: color.danger, dot: color.danger },
  review: { fill: "#EDEDED", text: color.navy, ring: "#9E9E9E", chipBg: "#EDEDED", chipText: color.neutral, dot: "#8C8C8C", dashed: true },
};
