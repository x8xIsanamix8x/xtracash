import { CalendarMonthRounded } from "@mui/icons-material";
import { Box, Stack, Typography } from "@mui/material";

import { brandThemes } from "@/theme/brands";
import { formatShortDate } from "../newBusinessViewModel";
import type { WalletCompanyLine } from "../walletLines";

const formatAmount = (value: number) => new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(value);

export function WalletDebtSummary({ line }: Readonly<{ line: WalletCompanyLine }>) {
  if (line.pagoTotal.bs <= 0 && line.pagoMinimo.bs <= 0) return null;

  const isTcp = line.empresa.tipoServicio === "TCP";
  const overdue = line.estadoPago === "BLOQUEADA" || line.estado === "BLOQUEADA";
  const tcpBeforeCutoff = isTcp && !overdue && line.pagoMinimo.bs <= 0;
  const dueDateLabel = line.fechaLimite ? formatShortDate(line.fechaLimite) : null;
  const rightColumnLabel = isTcp ? "Pago mínimo (Bs.)" : "Próximo pago (Bs.)";
  const paymentStatus = overdue
    ? "Inmediato · Vencido"
    : tcpBeforeCutoff
      ? "Corte el día 14"
      : !isTcp && dueDateLabel
        ? `Cuota · ${dueDateLabel}`
        : !isTcp
          ? "Próxima cuota"
          : "Pago próximo";

  return (
    <Box
      component="section"
      aria-label={`Deuda de ${line.empresa.nombre}`}
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
        gap: { xs: 1.5, sm: 2.5 },
        p: { xs: 2, sm: 2.5 },
        borderRadius: "22px",
        bgcolor: "#F8F8FA",
        boxShadow: "0 8px 22px rgba(14, 21, 64, 0.08)",
        fontFamily: brandThemes.default.fontFamily,
      }}
    >
      <Stack spacing={0.5} sx={{ minWidth: 0 }}>
        <Typography sx={{ color: "#72727D", fontSize: "0.875rem", lineHeight: 1.3, fontFamily: "inherit" }}>
          Deuda total (Bs.)
        </Typography>
        <Typography sx={{ color: "#303038", fontSize: "clamp(1.25rem, 5vw, 1.75rem)", fontWeight: 800, lineHeight: 1.15, fontFamily: "inherit", overflowWrap: "anywhere" }}>
          {formatAmount(line.pagoTotal.bs)}
        </Typography>
        <Typography sx={{ color: "#72727D", fontSize: "0.8125rem", fontFamily: "inherit" }}>
          USD {formatAmount(line.pagoTotal.usd)}
        </Typography>
      </Stack>
      <Stack spacing={0.5} sx={{ minWidth: 0, borderLeft: "2px dashed #A5A5AD", pl: { xs: 1.5, sm: 2.5 } }}>
        <Typography sx={{ color: "#72727D", fontSize: "0.875rem", lineHeight: 1.3, fontFamily: "inherit" }}>
          {rightColumnLabel}
        </Typography>
        {tcpBeforeCutoff ? (
          <>
            <Typography sx={{ color: "#303038", fontSize: "clamp(1.05rem, 4vw, 1.3rem)", fontWeight: 800, lineHeight: 1.2, fontFamily: "inherit" }}>
              Disponible el 14
            </Typography>
            <Typography sx={{ color: "#72727D", fontSize: "0.8125rem", fontFamily: "inherit" }}>
              Sin corte aún
            </Typography>
          </>
        ) : (
          <>
            <Typography sx={{ color: "#303038", fontSize: "clamp(1.25rem, 5vw, 1.75rem)", fontWeight: 800, lineHeight: 1.15, fontFamily: "inherit", overflowWrap: "anywhere" }}>
              {formatAmount(line.pagoMinimo.bs)}
            </Typography>
            <Typography sx={{ color: "#72727D", fontSize: "0.8125rem", fontFamily: "inherit" }}>
              USD {formatAmount(line.pagoMinimo.usd)}
            </Typography>
          </>
        )}
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", alignSelf: "flex-start", mt: 0.5, px: 1, py: 0.5, borderRadius: "999px", bgcolor: overdue ? "#FFF0E8" : "#EBF5F0", color: overdue ? "#D65424" : "#08755C" }}>
          <CalendarMonthRounded aria-hidden="true" sx={{ fontSize: 16 }} />
          <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, lineHeight: 1.2, fontFamily: "inherit", whiteSpace: "nowrap" }}>
            {paymentStatus}
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
}
