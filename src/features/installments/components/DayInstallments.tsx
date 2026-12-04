"use client";

import Link from "next/link";
import { Box, ButtonBase, Stack, Typography } from "@mui/material";

import { useBrandTheme } from "@/theme/BrandThemeProvider";

import type { CalendarEntryView, DaySummary } from "../calendar";
import { createCalendarColors } from "./calendarStyles";

function EntryCard({ entry }: Readonly<{ entry: CalendarEntryView }>) {
  const { brand } = useBrandTheme();
  const radius = `${brand.radius.inset}px`;
  const palette = createCalendarColors(brand)[entry.status];
  const red = entry.status === "late" || entry.status === "overdue";

  const content = (
    <Stack
      direction="row"
      sx={{
        width: "100%",
        overflow: "hidden",
        textAlign: "left",
        borderRadius: radius,
        border: "2px solid",
        borderColor: entry.status === "next" || red ? palette.ring : "#E3E3E8",
        bgcolor: brand.color.white,
      }}
    >
      <Stack
        aria-hidden="true"
        sx={{
          width: 58,
          flexShrink: 0,
          justifyContent: "center",
          textAlign: "center",
          bgcolor: red ? palette.ring : palette.fill,
          color: red ? brand.color.white : brand.color.navy,
        }}
      >
        <Typography sx={{ fontSize: "0.6875rem", fontWeight: 600, letterSpacing: "0.06em" }}>{entry.month}</Typography>
        <Typography sx={{ fontSize: "1.5rem", fontWeight: 800, lineHeight: 1 }}>{entry.dayLabel}</Typography>
      </Stack>
      <Stack spacing={0.25} sx={{ flex: 1, minWidth: 0, px: 1.25, py: 1 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Typography sx={{ flex: 1, minWidth: 0, color: brand.color.navy, fontSize: "0.875rem", fontWeight: 600, overflowWrap: "anywhere" }}>
            {entry.title} · {entry.numberLabel}
          </Typography>
          <Typography
            component="span"
            sx={{ flexShrink: 0, px: 1, py: 0.25, borderRadius: 99, bgcolor: palette.chipBg, color: palette.chipText, fontSize: "0.6875rem", fontWeight: 600, whiteSpace: "nowrap" }}
          >
            {entry.statusLabel}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: "baseline", justifyContent: "space-between" }}>
          <Typography sx={{ color: brand.color.navy, fontSize: "1.0625rem", fontWeight: 800 }}>{entry.amountLabel}</Typography>
          <Typography sx={{ color: red ? brand.color.danger : brand.color.neutral, fontSize: "0.75rem", whiteSpace: "nowrap" }}>{entry.dueLabel}</Typography>
        </Stack>
      </Stack>
    </Stack>
  );

  if (!entry.paymentHref) return content;
  return (
    <ButtonBase
      aria-label={`Pagar ${entry.title}, ${entry.numberLabel}, ${entry.amountLabel}, ${entry.statusLabel}, ${entry.dueLabel}`}
      component={Link}
      href={entry.paymentHref}
      sx={{
        width: "100%",
        display: "flex",
        borderRadius: radius,
        "&:focus-visible": { outline: `3px solid ${brand.color.calendarBlue}`, outlineOffset: 2 },
      }}
    >
      {content}
    </ButtonBase>
  );
}

/** CA3: las cuotas del día seleccionado, con el total si hay varias. */
export function DayInstallments({ summary }: Readonly<{ summary: DaySummary }>) {
  const { brand } = useBrandTheme();
  const radius = `${brand.radius.inset}px`;

  return (
    <Box aria-labelledby="day-installments-title" component="section">
      {/* Al cambiar de día se anuncia solo el título y el total, no cada tarjeta. */}
      <Stack aria-atomic="true" aria-live="polite" direction="row" spacing={1} sx={{ alignItems: "baseline", justifyContent: "space-between", mb: 1 }}>
        <Typography component="h2" id="day-installments-title" sx={{ color: brand.color.navy, fontSize: "0.9375rem", fontWeight: 700 }}>
          {summary.title}
        </Typography>
        {summary.totalLabel && (
          <Typography sx={{ color: brand.color.calendarBlue, fontSize: "0.875rem", fontWeight: 700, whiteSpace: "nowrap" }}>
            {summary.totalLabel}
          </Typography>
        )}
      </Stack>
      {summary.entries.length === 0 ? (
        <Typography sx={{ py: 2, borderRadius: radius, bgcolor: brand.color.neutralSurface, color: brand.color.neutral, fontSize: "0.875rem", textAlign: "center" }}>
          No tienes cuotas para este día
        </Typography>
      ) : (
        <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: "none" }}>
          {summary.entries.map((entry) => (
            <li key={entry.installmentId}>
              <EntryCard entry={entry} />
            </li>
          ))}
        </Stack>
      )}
    </Box>
  );
}
