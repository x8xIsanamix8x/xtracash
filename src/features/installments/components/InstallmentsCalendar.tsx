"use client";

import { useId, useState } from "react";
import {
  ArrowDropDownRounded,
  ChevronLeftRounded,
  ChevronRightRounded,
} from "@mui/icons-material";
import { Box, Button, ButtonBase, IconButton, Popover, Stack, Typography } from "@mui/material";

import { useBrandTheme } from "@/theme/BrandThemeProvider";

import {
  addMonths,
  dayAccessibleName,
  monthNames,
  monthTitle,
  statusLabels,
  type CalendarDay,
  type CalendarStatus,
  type MonthKey,
} from "../calendar";
import { createCalendarColors, type CalendarStatusStyle } from "./calendarStyles";
import { visuallyHidden } from "./InstallmentSchedule";

const weekdays = [
  { short: "D", name: "domingo" },
  { short: "L", name: "lunes" },
  { short: "M", name: "martes" },
  { short: "M", name: "miércoles" },
  { short: "J", name: "jueves" },
  { short: "V", name: "viernes" },
  { short: "S", name: "sábado" },
] as const;

/**
 * Puntos de 4 px separados 3 px, como en Figma (`dots`). Van en un solo SVG para que, al caer en
 * medio píxel, los tres se dibujen igual (con cajas sueltas el del medio se veía más chico).
 */
function DotRow({ count, fill }: Readonly<{ count: number; fill: string }>) {
  const width = count * 4 + (count - 1) * 3;
  // 1 px de aire por cada lado: si el último punto toca el borde del SVG, con escalas como 125 % el navegador lo recorta.
  return (
    <svg aria-hidden="true" focusable="false" height="6" overflow="visible" style={{ margin: -1 }} viewBox={`-1 -1 ${width + 2} 6`} width={width + 2}>
      {Array.from({ length: count }, (_, index) => <circle cx={2 + index * 7} cy="2" fill={fill} key={index} r="2" />)}
    </svg>
  );
}

function Dots({
  day,
  selected,
  colors,
  white,
  navy,
}: Readonly<{
  day: CalendarDay;
  selected: boolean;
  colors: Readonly<Record<CalendarStatus, CalendarStatusStyle>>;
  white: string;
  navy: string;
}>) {
  if (day.dots === 0) return null;
  const dotColor = selected ? white : day.status ? colors[day.status].dot : navy;
  // 8 px desde el borde de afuera (5 dentro del anillo de 3 px del seleccionado): más abajo el círculo se angosta y el tercer punto toca el borde.
  return (
    <Stack aria-hidden="true" direction="row" spacing="2px" sx={{ position: "absolute", bottom: selected ? 5 : 8, alignItems: "center", lineHeight: 0 }}>
      <DotRow count={day.dots} fill={dotColor} />
      {day.more && (
        <Typography component="span" sx={{ color: dotColor, fontSize: "0.5rem", fontWeight: 800, lineHeight: 1 }}>+</Typography>
      )}
    </Stack>
  );
}

function DayButton({ day, selected, onSelect }: Readonly<{ day: CalendarDay; selected: boolean; onSelect: (date: string) => void }>) {
  const { brand } = useBrandTheme();
  const colors = createCalendarColors(brand);
  const selectedBlue = brand.color.calendarSelectedBlue;

  if (!day.inMonth) {
    return (
      <Box aria-hidden="true" sx={{ display: "grid", placeItems: "center", height: 40, color: "#BDBDBD", fontSize: "0.875rem" }}>
        {day.day}
      </Box>
    );
  }

  const palette = day.status ? colors[day.status] : null;
  // Figma: el seleccionado es azul con un borde de 3 px por dentro del color del estado (el mismo del círculo).
  const selectedRing = !palette ? selectedBlue : palette.dashed || day.status === "late" || day.status === "overdue" ? palette.ring : palette.fill;
  return (
    <ButtonBase
      aria-label={dayAccessibleName(day)}
      aria-pressed={selected}
      onClick={() => onSelect(day.date)}
      sx={{
        position: "relative",
        justifySelf: "center",
        width: 40,
        height: 40,
        borderRadius: "50%",
        bgcolor: selected ? selectedBlue : palette?.fill ?? "transparent",
        color: selected ? brand.color.white : palette?.text ?? brand.color.navy,
        boxSizing: "border-box",
        border: selected ? `3px solid ${selectedRing}` : palette?.dashed ? `1.5px dashed ${palette.ring}` : "none",
        fontSize: "0.875rem",
        fontWeight: day.isToday || selected ? 800 : 500,
        textDecoration: day.isToday && !selected ? "underline" : "none",
        textUnderlineOffset: 3,
        "&:focus-visible": { outline: `3px solid ${selectedBlue}`, outlineOffset: 3 },
      }}
    >
      <Box component="span" sx={{ mt: day.dots ? -0.75 : 0 }}>{day.day}</Box>
      <Dots colors={colors} day={day} navy={brand.color.navy} selected={selected} white={brand.color.white} />
    </ButtonBase>
  );
}

function MonthPicker({
  value,
  years,
  onChange,
}: Readonly<{ value: MonthKey; years: readonly number[]; onChange: (value: MonthKey) => void }>) {
  const { brand } = useBrandTheme();
  const selectedBlue = brand.color.calendarSelectedBlue;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [year, setYear] = useState(value.year);
  const open = Boolean(anchor);
  const yearIndex = years.indexOf(year);

  return (
    <>
      <Button
        aria-expanded={open}
        aria-haspopup="dialog"
        endIcon={<ArrowDropDownRounded />}
        onClick={(event) => { setYear(value.year); setAnchor(event.currentTarget); }}
        sx={{ px: 1, color: brand.color.navy, fontSize: "0.875rem", fontWeight: 600, textTransform: "none" }}
      >
        {monthTitle(value)}
      </Button>
      <Popover
        anchorEl={anchor}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        onClose={() => setAnchor(null)}
        open={open}
        slotProps={{ paper: { role: "dialog", "aria-label": `Elegir mes, ${year}`, sx: { p: 1.5, borderRadius: 3, width: 260 } } }}
      >
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
          <IconButton aria-label="Año anterior" disabled={yearIndex <= 0} onClick={() => setYear(years[yearIndex - 1])} size="small">
            <ChevronLeftRounded />
          </IconButton>
          <Typography aria-hidden="true" sx={{ color: brand.color.navy, fontWeight: 700 }}>{year}</Typography>
          <IconButton aria-label="Año siguiente" disabled={yearIndex >= years.length - 1} onClick={() => setYear(years[yearIndex + 1])} size="small">
            <ChevronRightRounded />
          </IconButton>
        </Stack>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 0.75 }}>
          {monthNames.map((name, index) => {
            const current = value.year === year && value.month === index + 1;
            return (
              <Button
                aria-pressed={current}
                aria-label={`${name} ${year}`}
                key={name}
                onClick={() => { onChange({ year, month: index + 1 }); setAnchor(null); }}
                size="small"
                sx={{
                  borderRadius: 99,
                  textTransform: "none",
                  fontWeight: 600,
                  color: current ? brand.color.white : brand.color.navy,
                  bgcolor: current ? selectedBlue : "transparent",
                  "&:hover": { bgcolor: current ? selectedBlue : brand.color.surfaceTint },
                }}
              >
                {name.slice(0, 3)}
              </Button>
            );
          })}
        </Box>
      </Popover>
    </>
  );
}

function LegendItem({ status }: Readonly<{ status: CalendarStatus }>) {
  const { brand } = useBrandTheme();
  const palette = createCalendarColors(brand)[status];
  return (
    <Stack component="li" direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
      <Box
        aria-hidden="true"
        sx={{
          width: 9,
          height: 9,
          borderRadius: "50%",
          bgcolor: status === "late" || status === "overdue" ? palette.ring : palette.fill,
          border: palette.dashed ? `1px dashed ${palette.ring}` : "none",
        }}
      />
      <Typography component="span" sx={{ color: brand.color.navy, fontSize: "0.6875rem" }}>
        {status === "late" ? "Vencida" : statusLabels[status]}
      </Typography>
    </Stack>
  );
}

export function InstallmentsCalendar({
  month,
  weeks,
  years,
  selected,
  onMonthChange,
  onSelect,
}: Readonly<{
  month: MonthKey;
  weeks: readonly (readonly CalendarDay[])[];
  years: readonly number[];
  selected: string;
  onMonthChange: (value: MonthKey) => void;
  onSelect: (date: string) => void;
}>) {
  const { brand } = useBrandTheme();
  const days = weeks.flat().filter((day) => day.inMonth);
  const statuses = new Set(days.flatMap((day) => day.statuses));
  const hasPartial = statuses.has("partial");
  const hasRed = statuses.has("late") || statuses.has("overdue");
  const hasReview = statuses.has("review");
  const legend: CalendarStatus[] = [
    "next",
    ...(hasPartial ? ["partial" as const] : []),
    "pending",
    "paid",
    ...(hasRed ? ["late" as const] : []),
    ...(hasReview ? ["review" as const] : []),
  ];
  const titleId = useId();
  const canGoBack = years.length === 0 || month.year > years[0] || month.month > 1;
  const canGoForward = years.length === 0 || month.year < years[years.length - 1] || month.month < 12;

  return (
    <Stack spacing={1.25}>
      <Box
        aria-labelledby={titleId}
        component="section"
        sx={{ p: 1.5, borderRadius: 4, border: "1px solid #E3E3E8", bgcolor: brand.color.white }}
      >
        <Typography component="h2" id={titleId} sx={visuallyHidden}>
          Calendario de cuotas, {monthTitle(month)}
        </Typography>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 0.5 }}>
          <MonthPicker onChange={onMonthChange} value={month} years={years} />
          <Stack direction="row">
            <IconButton aria-label="Mes anterior" disabled={!canGoBack} onClick={() => onMonthChange(addMonths(month, -1))} size="small" sx={{ color: brand.color.navy }}>
              <ChevronLeftRounded />
            </IconButton>
            <IconButton aria-label="Mes siguiente" disabled={!canGoForward} onClick={() => onMonthChange(addMonths(month, 1))} size="small" sx={{ color: brand.color.navy }}>
              <ChevronRightRounded />
            </IconButton>
          </Stack>
        </Stack>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", rowGap: 0.75 }}>
          {weekdays.map((weekday) => (
            <Box component="abbr" key={weekday.name} sx={{ display: "grid", placeItems: "center", height: 28, color: brand.color.navy, fontSize: "0.8125rem", textDecoration: "none" }} title={weekday.name}>
              {weekday.short}
            </Box>
          ))}
          {weeks.flat().map((day) => (
            <DayButton day={day} key={day.date} onSelect={onSelect} selected={day.inMonth && day.date === selected} />
          ))}
        </Box>
      </Box>
      <Stack spacing={0.5} sx={{ alignItems: "center" }}>
        <Stack aria-label="Leyenda del calendario" component="ul" direction="row" sx={{ flexWrap: "wrap", justifyContent: "center", columnGap: 1.5, rowGap: 0.5, m: 0, p: 0, listStyle: "none" }}>
          {legend.map((status) => <LegendItem key={status} status={status} />)}
        </Stack>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
          <Box sx={{ display: "flex", lineHeight: 0 }}>
            <DotRow count={3} fill="#8C8C8C" />
          </Box>
          <Typography component="span" sx={{ color: brand.color.navy, fontSize: "0.6875rem" }}>Varias cuotas el mismo día</Typography>
        </Stack>
      </Stack>
    </Stack>
  );
}
