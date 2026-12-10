"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronRightRounded,
  LockRounded,
  SwapHorizRounded,
  VisibilityOffRounded,
  VisibilityRounded,
} from "@mui/icons-material";
import { Box, Button, IconButton, Stack, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";

import { brandThemes } from "@/theme/brands";
import type { HomeDashboardViewModel } from "../newBusinessTypes";
import type { WalletCompanyLine } from "../walletLines";

type MultiCompanyWalletStackProps = Readonly<{
  lines: readonly WalletCompanyLine[];
  activeLineId: string;
  balance: HomeDashboardViewModel["balance"];
  expanded?: boolean;
  onSelectLine: (lineaId: string) => void;
}>;

const COMPACT_PEEK_LIMIT = 2;

export function formatWalletBs(value: number): string {
  return `Bs. ${new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

function formatShortDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const parsed = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("es-VE", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(parsed);
}

function CompanyMark({
  line,
  size = 24,
}: Readonly<{
  line: WalletCompanyLine;
  size?: number;
}>) {
  const theme = brandThemes[line.brandId];
  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: "7px",
        bgcolor: "rgba(255, 255, 255, 0.96)",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        overflow: "hidden",
        p: "2px",
        boxShadow: "0 1px 3px rgba(0,0,0,0.14)",
      }}
    >
      <Image
        alt={line.empresa.nombre}
        height={size - 4}
        priority
        src={theme.logo.src}
        style={{
          maxWidth: "100%",
          maxHeight: "100%",
          width: "auto",
          height: "auto",
          objectFit: "contain",
        }}
        width={size - 4}
      />
    </Box>
  );
}

export function MultiCompanyWalletStack({
  lines,
  activeLineId,
  balance,
  expanded = false,
  onSelectLine,
}: MultiCompanyWalletStackProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [hasChangedCompany, setHasChangedCompany] = useState(false);

  const activeIndex = Math.max(
    0,
    lines.findIndex((line) => line.lineaId === activeLineId),
  );
  const activeLine = lines[activeIndex] ?? lines[0];
  if (!activeLine) return null;

  const otherLines = lines.filter((line) => line.lineaId !== activeLine.lineaId);
  const visibleStackedLines = expanded ? otherLines : otherLines.slice(0, COMPACT_PEEK_LIMIT);
  const activeTheme = brandThemes[activeLine.brandId];
  const progressPct = activeLine.limite.bs > 0
    ? Math.min(100, Math.max(0, (activeLine.usado.bs / activeLine.limite.bs) * 100))
    : 0;
  const dueDateLabel = formatShortDate(activeLine.fechaLimite);
  const isReportAction = balance.primaryAction === "reportInstallment";
  const selectedLineQuery = `?lineaId=${encodeURIComponent(activeLine.lineaId)}`;
  const ctaHref = `${isReportAction ? "/installments" : "/mobile-payment"}${selectedLineQuery}`;
  const ctaLabel = isReportAction ? balance.primaryActionLabel : "Usar mi disponible";

  return (
    <Box
      component="section"
      aria-label={`Wallet de ${lines.length} empresas vinculadas`}
      sx={{ position: "relative" }}
    >
      {expanded && (
        <Box
          sx={{
            mb: 1.5,
            px: 1.75,
            py: 1,
            borderRadius: "999px",
            bgcolor: "#FFFFFF",
            border: "1px solid rgba(14, 21, 64, 0.08)",
            boxShadow: "0 2px 8px rgba(14, 21, 64, 0.05)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 0.75,
          }}
        >
          <SwapHorizRounded sx={{ fontSize: 16, color: activeTheme.color.primary, flexShrink: 0 }} />
          <Typography
            sx={{
              fontSize: "0.75rem",
              fontWeight: 600,
              color: activeTheme.color.navy,
              lineHeight: 1.25,
            }}
          >
            Toca cualquiera de tus {lines.length} empresas para operar con su saldo
          </Typography>
        </Box>
      )}

      <Stack spacing={0}>
        {visibleStackedLines.map((line, index) => {
          const lineTheme = brandThemes[line.brandId];
          const isOverdueOrBlocked = line.estado === "BLOQUEADA"
            || line.estado === "SUSPENDIDA"
            || line.estadoPago === "BLOQUEADA";
          const isUpcomingDue = !isOverdueOrBlocked && line.estadoPago === "PENDIENTE_PAGO";
          const lineDueDate = formatShortDate(line.fechaLimite);

          const pillLabel = line.estado === "SUSPENDIDA"
            ? "Suspendida"
            : isOverdueOrBlocked
              ? `Mora · ${formatWalletBs(line.pagoMinimo.bs)}`
              : isUpcomingDue
                ? (lineDueDate
                  ? `Cuota ${lineDueDate} · ${formatWalletBs(line.pagoMinimo.bs)}`
                  : `Cuota próxima · ${formatWalletBs(line.pagoMinimo.bs)}`)
                : `${formatWalletBs(line.disponible.bs)} · Al día`;

          const pillBg = isOverdueOrBlocked
            ? "#DC2626"
            : isUpcomingDue
              ? "#F5B800"
              : "rgba(0, 0, 0, 0.22)";
          const pillTextColor = isUpcomingDue ? "#1C1514" : "#FFFFFF";

          return (
            <Box
              key={line.lineaId}
              component="button"
              type="button"
              onClick={() => {
                setHasChangedCompany(true);
                onSelectLine(line.lineaId);
              }}
              aria-label={`Línea ${line.empresa.nombre}, ${index + 1} de ${lines.length}, disponible ${formatWalletBs(line.disponible.bs)}`}
              sx={{
                all: "unset",
                boxSizing: "border-box",
                cursor: "pointer",
                width: "100%",
                display: "flex",
                flexDirection: "column",
                gap: expanded ? "6px" : 0,
                px: "20px",
                pt: "14px",
                pb: expanded ? "34px" : "30px",
                mb: "-20px",
                borderRadius: "20.6px 20.6px 0 0",
                border: "1px solid rgba(255, 255, 255, 0.28)",
                borderBottom: "none",
                bgcolor: lineTheme.color.availableCard,
                color: "#FFFFFF",
                boxShadow: "0 8px 12px rgba(14, 21, 64, 0.08)",
                transition: "transform 160ms ease, filter 160ms ease",
                position: "relative",
                zIndex: index + 1,
                "&:hover": {
                  transform: "translateY(-2px)",
                  filter: "brightness(1.04)",
                },
                "&:focus-visible": {
                  outline: "2px solid #FFFFFF",
                  outlineOffset: -3,
                },
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                  width: "100%",
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                  <CompanyMark line={line} size={24} />
                  <Typography
                    sx={{
                      fontWeight: 700,
                      fontSize: "0.8125rem",
                      letterSpacing: "-0.02em",
                      color: "#FFFFFF",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {line.empresa.nombre}
                  </Typography>
                </Stack>
                <Box
                  sx={{
                    px: "10px",
                    py: "4px",
                    borderRadius: "999px",
                    flexShrink: 0,
                    bgcolor: pillBg,
                    color: pillTextColor,
                    fontSize: "0.6875rem",
                    fontWeight: 700,
                    letterSpacing: "-0.02em",
                    lineHeight: 1.2,
                    whiteSpace: "nowrap",
                  }}
                >
                  {pillLabel}
                </Box>
              </Box>
              {expanded && line.descripcionPlan && (
                <Typography
                  sx={{
                    fontSize: "0.71875rem",
                    fontWeight: 500,
                    color: "rgba(255, 255, 255, 0.78)",
                    letterSpacing: "-0.01em",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {line.descripcionPlan}
                </Typography>
              )}
            </Box>
          );
        })}

        {/* Tarjeta activa al frente */}
        <Box
          key={activeLine.lineaId}
          aria-live="polite"
          sx={{
            position: "relative",
            zIndex: visibleStackedLines.length + 2,
            borderRadius: "20.6px",
            border: "1px solid rgba(255, 255, 255, 0.24)",
            bgcolor: activeTheme.color.availableCard,
            color: "#FFFFFF",
            px: "20px",
            py: "16px",
            boxShadow: "0 12px 16px rgba(14, 21, 64, 0.14)",
            animation: hasChangedCompany
              ? "wallet-card-settle 300ms cubic-bezier(0.22, 1, 0.36, 1) both"
              : "none",
            "@keyframes wallet-card-settle": {
              from: { transform: "translateY(-14px)" },
              to: { transform: "translateY(0)" },
            },
            "@media (prefers-reduced-motion: reduce)": {
              animation: "none",
            },
          }}
        >
          <Stack spacing="10px">
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", minHeight: 24 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                <CompanyMark line={activeLine} size={24} />
                <Typography
                  component="div"
                  sx={{
                    color: "#FFFFFF",
                    fontWeight: 500,
                    fontSize: "0.8125rem",
                    lineHeight: 1.2,
                    letterSpacing: "-0.02em",
                    display: "flex",
                    alignItems: "center",
                    gap: 0.5,
                  }}
                >
                  {(activeLine.estado !== "ACTIVA") && <LockRounded sx={{ fontSize: 15 }} />}
                  <span>Disponible · {activeLine.empresa.nombre}</span>
                </Typography>
              </Stack>
              <IconButton
                aria-label={isVisible ? "Ocultar montos" : "Mostrar montos"}
                onClick={() => setIsVisible((v) => !v)}
                size="small"
                sx={{
                  color: "#FFFFFF",
                  width: 26,
                  height: 26,
                  p: 0,
                  "&:hover": { bgcolor: alpha("#FFFFFF", 0.14) },
                }}
              >
                {isVisible ? <VisibilityRounded sx={{ fontSize: 19 }} /> : <VisibilityOffRounded sx={{ fontSize: 19 }} />}
              </IconButton>
            </Stack>

            <Typography
              sx={{
                fontSize: "1.95rem",
                fontWeight: 800,
                lineHeight: "34px",
                letterSpacing: "-0.025em",
                color: "#FFFFFF",
              }}
            >
              {isVisible ? formatWalletBs(activeLine.disponible.bs) : "Bs. •••••••"}
            </Typography>

            <Stack spacing="5px">
              <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
                <Typography sx={{ fontSize: "0.75rem", lineHeight: 1.2, color: "#FFFFFF", fontWeight: 600, letterSpacing: "-0.02em" }}>
                  Consumido: {isVisible ? formatWalletBs(activeLine.usado.bs) : "••••"}
                </Typography>
                <Typography sx={{ fontSize: "0.75rem", lineHeight: 1.2, color: "rgba(255, 255, 255, 0.84)", fontWeight: 400, letterSpacing: "-0.02em" }}>
                  Línea: {isVisible ? formatWalletBs(activeLine.limite.bs) : "••••"}
                </Typography>
              </Stack>
              <Box
                sx={{
                  height: 6,
                  width: "100%",
                  borderRadius: "999px",
                  bgcolor: "rgba(255, 255, 255, 0.24)",
                  overflow: "hidden",
                }}
              >
                <Box
                  sx={{
                    height: "100%",
                    width: `${progressPct}%`,
                    borderRadius: "999px",
                    bgcolor: "#FFFFFF",
                    transition: "width 240ms ease",
                  }}
                />
              </Box>
            </Stack>

            {/* Franja interior de siguiente cuota (52px Figma) */}
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                px: "12px",
                py: "8px",
                minHeight: 50,
                borderRadius: "12px",
                bgcolor: "rgba(0, 0, 0, 0.18)",
              }}
            >
              <Stack spacing="2px" sx={{ minWidth: 0 }}>
                <Typography
                  sx={{
                    fontSize: "0.6875rem",
                    lineHeight: 1.2,
                    color: "rgba(255, 255, 255, 0.86)",
                    fontWeight: 400,
                    letterSpacing: "-0.01em",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {dueDateLabel
                    ? `Siguiente cuota · Vence ${dueDateLabel}`
                    : activeLine.empresa.tipoServicio === "TCP"
                      ? "Corte mensual · Día 14"
                      : "Estado de pagos"}
                </Typography>
                <Typography
                  sx={{
                    fontSize: "0.9375rem",
                    lineHeight: 1.2,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    letterSpacing: "-0.02em",
                  }}
                >
                  {activeLine.pagoMinimo.bs > 0
                    ? (isVisible ? formatWalletBs(activeLine.pagoMinimo.bs) : "Bs. ••••")
                    : activeLine.empresa.tipoServicio === "TCP" && activeLine.pagoTotal.bs > 0
                      ? "Sin corte aún"
                      : "Al día"}
                </Typography>
              </Stack>
              <Button
                component={Link}
                href={`/installments${selectedLineQuery}`}
                size="small"
                endIcon={<ChevronRightRounded sx={{ fontSize: 14, ml: -0.5 }} />}
                sx={{
                  borderRadius: "999px",
                  px: "10px",
                  py: "3px",
                  minHeight: 24,
                  minWidth: "auto",
                  lineHeight: 1.2,
                  flexShrink: 0,
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: "0.6875rem",
                  letterSpacing: "-0.01em",
                  color: activeLine.estadoPago === "PENDIENTE_PAGO" ? "#1C1514" : "#FFFFFF",
                  bgcolor: activeLine.estadoPago === "BLOQUEADA"
                    ? "#DC2626"
                    : activeLine.estadoPago === "PENDIENTE_PAGO"
                      ? "#F5B800"
                      : "rgba(255, 255, 255, 0.18)",
                  "&:hover": {
                    bgcolor: activeLine.estadoPago === "BLOQUEADA"
                      ? "#B91C1C"
                      : activeLine.estadoPago === "PENDIENTE_PAGO"
                        ? "#D9A300"
                        : "rgba(255, 255, 255, 0.28)",
                  },
                }}
              >
                {activeLine.estadoPago === "BLOQUEADA"
                  ? "Mora · Pagar"
                  : activeLine.estadoPago === "PENDIENTE_PAGO"
                    ? "Pagar cuota"
                    : "Al día · Pagar"}
              </Button>
            </Box>

            <Button
              component={Link}
              fullWidth
              href={ctaHref}
              variant="contained"
              sx={{
                minHeight: 42,
                height: 44,
                borderRadius: "40px",
                px: "16px",
                textTransform: "none",
                bgcolor: activeTheme.color.ctaBg,
                color: "#FFFFFF",
                fontSize: "0.875rem",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                boxShadow: "none",
                "&:hover": {
                  bgcolor: activeTheme.color.ctaHoverBg,
                  boxShadow: "none",
                },
              }}
            >
              {ctaLabel}
            </Button>
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
}
