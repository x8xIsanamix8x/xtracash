"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CloudOffRounded,
  ReplayRounded,
  TaskAltRounded,
} from "@mui/icons-material";
import { Button, Skeleton, Stack } from "@mui/material";

import { homeVisualTokens } from "@/features/home/homeVisualTokens";

import { getCaracasCalendarDate } from "./calendarDate";
import {
  buildMonth,
  createCalendarEntries,
  createDaySummary,
  getInitialDate,
  groupByDate,
  monthOf,
  selectableYears,
  type MonthKey,
} from "./calendar";
import { calendarBlue } from "./components/calendarStyles";
import { DayInstallments } from "./components/DayInstallments";
import { InstallmentsCalendar } from "./components/InstallmentsCalendar";
import { InstallmentsHeader } from "./components/InstallmentsHeader";
import { pillButton, StateCard } from "./components/StateCard";
import { InstallmentsScreen } from "./components/InstallmentsScreen";
import { useInstallmentsOverview } from "./InstallmentsProvider";
import type { FinancingSchedule } from "./types";

const reducedMotion = {
  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
} as const;

function ListSkeleton() {
  return (
    <Stack aria-busy="true" aria-label="Cargando tus cuotas" role="status" spacing={1.5}>
      {[0, 1].map((key) => (
        <Skeleton
          animation="wave"
          aria-hidden="true"
          height={104}
          key={key}
          sx={{ borderRadius: `${homeVisualTokens.radius.card}px`, ...reducedMotion }}
          variant="rounded"
        />
      ))}
    </Stack>
  );
}

export function InstallmentsListView({ variant = "standard" }: Readonly<{ variant?: "standard" | "marketplace" }>) {
  const overview = useInstallmentsOverview();

  const content = (() => {
    if (overview.status === "loading") return <ListSkeleton />;

    if (overview.status === "error") {
      return (
        <StateCard
          action={(
            <Button
              onClick={overview.retry}
              startIcon={<ReplayRounded />}
              sx={pillButton}
              variant="contained"
            >
              Reintentar
            </Button>
          )}
          description={overview.error === "network"
            ? "Revisa tu conexión a internet e inténtalo nuevamente."
            : "Ocurrió un problema al consultar tus cuotas. Inténtalo nuevamente."}
          icon={<CloudOffRounded />}
          title="No pudimos cargar tus cuotas"
        />
      );
    }

    if (overview.data.schedules.length === 0) {
      return (
        <StateCard
          action={(
            <Button component={Link} href={variant === "marketplace" ? "/marketplace" : "/home"} sx={pillButton} variant="contained">
              {variant === "marketplace" ? "Volver al catálogo" : "Volver al inicio"}
            </Button>
          )}
          description="No tienes cuotas pendientes por pagar."
          icon={<TaskAltRounded />}
          title="Estás al día"
        />
      );
    }

    return <InstallmentsCalendarPanel schedules={overview.data.schedules} variant={variant} />;
  })();

  return (
    <InstallmentsScreen variant={variant}>
      <Stack spacing={variant === "marketplace" ? 1.25 : 2.5}>
        <InstallmentsHeader title="Mis Cuotas" variant={variant} />
        {content}
      </Stack>
    </InstallmentsScreen>
  );
}

const secondaryButton = {
  minHeight: 50,
  borderRadius: 99,
  borderColor: "#E3E3E8",
  bgcolor: "#F8F8FA",
  color: calendarBlue,
  fontSize: "1rem",
  fontWeight: 800,
  textTransform: "none",
  boxShadow: "0 1px 2px rgba(0,0,0,.14)",
  "&:hover": { borderColor: "#D5D5DC", bgcolor: "#F4F4F7" },
} as const;

/** SPEC-10: cuotas del día arriba, calendario y botones (Figma `mis_cuotas_v2`). */
function InstallmentsCalendarPanel({
  schedules,
  variant,
}: Readonly<{ schedules: readonly FinancingSchedule[]; variant: "standard" | "marketplace" }>) {
  const [today] = useState(() => getCaracasCalendarDate());
  const entries = useMemo(() => createCalendarEntries(schedules, today), [schedules, today]);
  const byDate = useMemo(() => groupByDate(entries), [entries]);
  const years = useMemo(() => selectableYears(entries, today), [entries, today]);
  const [selected, setSelected] = useState(() => getInitialDate(entries, today));
  const [month, setMonth] = useState<MonthKey>(() => monthOf(selected));

  const weeks = buildMonth(month, byDate, today);
  const summary = createDaySummary(selected, byDate, today, variant === "marketplace" ? "/marketplace/cuotas" : "/installments");

  return (
    <Stack spacing={2}>
      <DayInstallments summary={summary} />
      <InstallmentsCalendar
        month={month}
        onMonthChange={setMonth}
        onSelect={setSelected}
        selected={selected}
        weeks={weeks}
        years={years}
      />
      {(summary.primaryAction || summary.instructionsHref) && (
        <Stack spacing={1.25} sx={{ pt: 0.5 }}>
          {summary.primaryAction && (
            <Button
              component={Link}
              href={summary.primaryAction.href}
              sx={{ minHeight: 50, borderRadius: 99, bgcolor: calendarBlue, fontSize: "1rem", fontWeight: 800, textTransform: "none", boxShadow: "none", "&:hover": { bgcolor: "#2148D2", boxShadow: "none" } }}
              variant="contained"
            >
              {summary.primaryAction.label}
            </Button>
          )}
          {summary.instructionsHref && (
            <Button component={Link} href={summary.instructionsHref} sx={secondaryButton} variant="outlined">
              Ver instrucciones de pago
            </Button>
          )}
        </Stack>
      )}
    </Stack>
  );
}
