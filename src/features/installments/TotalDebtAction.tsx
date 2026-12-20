"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { ChevronRightRounded, HourglassTopRounded, ReceiptLongRounded } from "@mui/icons-material";
import { Box, Button, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";

import { formatBolivars } from "@/features/home/presentation";
import { useBrandTheme } from "@/theme/BrandThemeProvider";

import { parseTotalDebtQuote } from "./totalDebt";
import type { TotalDebtQuote } from "./totalDebt";

type QuoteState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; quote: TotalDebtQuote }>
  | Readonly<{ status: "error" }>;

function TotalDebtCard({
  icon,
  title,
  titleId,
  badge,
  children,
}: Readonly<{ icon: ReactNode; title: string; titleId: string; badge?: ReactNode; children: ReactNode }>) {
  const { brand } = useBrandTheme();
  const { color } = brand;

  return (
    <Card
      aria-labelledby={titleId}
      component="section"
      variant="outlined"
      sx={{
        borderColor: color.lavender,
        borderRadius: `${brand.radius.card}px`,
        bgcolor: color.white,
        boxShadow: `0 8px 24px ${alpha(color.navy, 0.06)}`,
      }}
    >
      <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 44,
              height: 44,
              flexShrink: 0,
              display: "grid",
              placeItems: "center",
              borderRadius: "50%",
              bgcolor: color.surfaceTint,
              color: color.violet,
              "& svg": { fontSize: 24 },
            }}
          >
            {icon}
          </Box>
          <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
              <Typography component="h2" id={titleId} sx={{ color: color.navy, fontSize: "1rem", fontWeight: 700 }}>
                {title}
              </Typography>
              {badge}
            </Stack>
            {children}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

/**
 * Acceso al pago de toda la deuda de la empresa activa. Solo se muestra con el
 * listado cargado; si la consulta falla ofrece reintentar sin tapar las cuotas.
 */
export function TotalDebtAction({ lineaId }: Readonly<{ lineaId: string | null }>) {
  const { brand } = useBrandTheme();
  const { color } = brand;
  const [state, setState] = useState<QuoteState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!lineaId) return;
    const controller = new AbortController();
    fetch(`/api/installments/total-payment?lineaId=${encodeURIComponent(lineaId)}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("quote");
        const quote = parseTotalDebtQuote(await response.json());
        if (!quote) throw new Error("quote");
        if (!controller.signal.aborted) setState({ status: "ready", quote });
      })
      .catch(() => { if (!controller.signal.aborted) setState({ status: "error" }); });
    return () => controller.abort();
  }, [lineaId, attempt]);

  if (!lineaId || state.status === "loading") return null;

  if (state.status === "error") {
    return (
      <Stack direction="row" role="status" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
        <Typography sx={{ color: color.neutral, fontSize: "0.8125rem" }}>
          No pudimos consultar tu deuda total.
        </Typography>
        <Button
          onClick={() => { setState({ status: "loading" }); setAttempt((n) => n + 1); }}
          size="small"
          sx={{ color: color.installmentsPrimary, fontWeight: 600, textTransform: "none" }}
        >
          Reintentar
        </Button>
      </Stack>
    );
  }

  const { quote } = state;
  if (!quote.tieneDeuda) return null;

  if (quote.tieneReportePendiente) {
    return (
      <TotalDebtCard
        badge={(
          <Chip
            label="En revisión"
            size="small"
            sx={{ bgcolor: color.surfaceTint, color: color.violet, fontWeight: 600, flexShrink: 0 }}
          />
        )}
        icon={<HourglassTopRounded />}
        title="Pago de deuda total"
        titleId="total-debt-title"
      >
        <Typography role="status" sx={{ color: color.neutral, fontSize: "0.875rem" }}>
          Estamos validando tu pago para saldar la deuda de esta empresa. Tus cuotas se
          actualizarán cuando se apruebe.
        </Typography>
      </TotalDebtCard>
    );
  }

  const consumptions = quote.cantidadConsumos === 1 ? "tu consumo pendiente" : `tus ${quote.cantidadConsumos} consumos pendientes`;

  return (
    <TotalDebtCard icon={<ReceiptLongRounded />} title="Salda toda tu deuda" titleId="total-debt-title">
      <Typography sx={{ color: color.neutral, fontSize: "0.875rem" }}>
        Paga de una sola vez {consumptions} de esta empresa.
      </Typography>
      <Box>
        <Typography sx={{ color: color.neutral, fontSize: "0.75rem" }}>Total a hoy</Typography>
        <Typography sx={{ color: color.navy, fontSize: "1.25rem", fontWeight: 700 }}>
          {formatBolivars(quote.total.bs)}
        </Typography>
      </Box>
      <Button
        component={Link}
        endIcon={<ChevronRightRounded />}
        fullWidth
        href={`/installments/total-payment?lineaId=${encodeURIComponent(lineaId)}`}
        variant="outlined"
        sx={{
          minHeight: 48,
          borderRadius: 99,
          borderWidth: 1.5,
          borderColor: color.installmentsPrimary,
          color: color.installmentsPrimary,
          fontSize: "0.9375rem",
          fontWeight: 700,
          textTransform: "none",
          "&:hover": { borderWidth: 1.5, bgcolor: alpha(color.installmentsPrimary, 0.06) },
        }}
      >
        Pagar deuda total
      </Button>
    </TotalDebtCard>
  );
}
