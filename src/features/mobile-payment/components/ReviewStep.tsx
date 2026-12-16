"use client";

import {
  Box,
  Button,
  CircularProgress,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";

import { APP_BOTTOM_NAVIGATION_HEIGHT } from "@/components/AppBottomNavigation";
import { PrimaryFinancialCard } from "@/components/PrimaryFinancialCard";
import { useBrandTheme } from "@/theme/BrandThemeProvider";

import {
  formatBsAmount,
  formatDocument,
  formatPhone,
} from "../format";
import { getPaymentIconLabel } from "../paymentPurpose";
import type {
  Bank,
  FinancingPlan,
  PaymentIconId,
  ResolvedRecipient,
} from "../types";

type ReviewStepProps = Readonly<{
  amountLabel: string;
  availableLabel: string;
  bank: Bank;
  companyName?: string;
  feeLabel: string;
  financing: FinancingPlan;
  iconId: PaymentIconId | null;
  isSubmitting: boolean;
  label: string;
  rateLabel: string;
  recipient: ResolvedRecipient;
  totalLabel: string;
  receivedLabel?: string | null;
  isLaMundial?: boolean;
  onBack: () => void;
  onConfirm: () => void;
}>;

type ReviewRowProps = Readonly<{
  label: string;
  value: string;
  strong?: boolean;
}>;

function ReviewRow({ label, value, strong = false }: ReviewRowProps) {
  return (
    <Stack
      component="div"
      direction="row"
      sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 2 }}
    >
      <Typography
        component="dt"
        sx={{ color: "#64748B", fontSize: "0.8125rem", fontWeight: strong ? 600 : 500 }}
      >
        {label}
      </Typography>
      <Typography
        component="dd"
        sx={{
          m: 0,
          color: "#0B1141",
          fontSize: "0.8125rem",
          fontWeight: strong ? 700 : 600,
          textAlign: "right",
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

const dueDateFormatter = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatDueDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return Number.isNaN(date.getTime()) ? value : dueDateFormatter.format(date);
}

export function ReviewStep({
  amountLabel,
  bank,
  companyName,
  feeLabel,
  financing,
  iconId,
  isSubmitting,
  label,
  recipient,
  totalLabel,
  receivedLabel = null,
  isLaMundial = false,
  onBack,
  onConfirm,
}: ReviewStepProps) {
  const { brand } = useBrandTheme();
  const isTcp = receivedLabel !== null || financing.level === 0;
  const firstInstallment = financing.installments[0];
  const displayAmount = receivedLabel ?? amountLabel;
  const originLabel = companyName?.trim() || brand.logo.appName || "Impúlsate";
  const conceptDisplay = iconId
    ? `${label} · ${getPaymentIconLabel(iconId)}`
    : label;

  return (
    <Box
      aria-busy={isSubmitting}
      sx={{ flex: 1, display: "flex", flexDirection: "column" }}
    >
      <Stack spacing={2} sx={{ flex: 1 }}>
        <PrimaryFinancialCard labelledBy="mobile-payment-total-title">
          <Stack spacing={0.75} sx={{ alignItems: "center", textAlign: "center", py: 0.5 }}>
            <Typography
              id="mobile-payment-total-title"
              sx={{ color: alpha("#fff", 0.85), fontSize: "0.8125rem", fontWeight: 500 }}
            >
              ¿Confirmas enviar este Pago Móvil?
            </Typography>
            <Typography
              sx={{
                fontSize: "clamp(1.875rem, 8.5vw, 2.25rem)",
                fontWeight: 800,
                letterSpacing: "-0.03em",
                lineHeight: 1.1,
                overflowWrap: "anywhere",
              }}
            >
              {displayAmount}
            </Typography>
            <Typography
              sx={{ color: alpha("#fff", 0.88), fontSize: "0.8125rem", fontWeight: 600 }}
            >
              a {recipient.name} · {formatPhone(recipient.phone)}
            </Typography>
          </Stack>
        </PrimaryFinancialCard>

        <Box
          sx={{
            p: 2.25,
            borderRadius: "20.6px",
            bgcolor: "common.white",
            border: "1px solid #E2E5F2",
            boxShadow: "0 4px 16px rgba(11, 17, 65, 0.05)",
          }}
        >
          <Box component="dl" sx={{ m: 0, display: "grid", gap: 1.25 }}>
            <ReviewRow label="Origen" value={originLabel} />
            <ReviewRow
              label="Documento de identidad"
              value={formatDocument(recipient.documentType, recipient.documentNumber)}
            />
            <ReviewRow label="Banco destino" value={`${bank.code} · ${bank.name}`} />
            <ReviewRow label="Concepto" value={conceptDisplay} />
          </Box>

          <Divider sx={{ my: 1.75, borderColor: "#EEF0F6" }} />

          <Box component="dl" sx={{ m: 0, display: "grid", gap: 1.1 }}>
            {!isLaMundial && (
              <ReviewRow label={isTcp ? "Monto solicitado" : "Monto a enviar"} value={amountLabel} />
            )}
            {!isLaMundial && (
              <ReviewRow label={isTcp ? "Comisión (en cuotas)" : "Comisión"} value={feeLabel} />
            )}
            {isLaMundial && (
              <ReviewRow label="Monto a enviar" value={displayAmount} />
            )}
            <ReviewRow label="Total a descontar" strong value={totalLabel} />
          </Box>

          {recipient.saveToDirectory && (
            <Typography sx={{ mt: 1.5, color: "#64748B", fontSize: "0.75rem" }}>
              Se guardará en tu directorio como “{recipient.name}” al completarse el pago.
            </Typography>
          )}
        </Box>

        <Box
          component="section"
          aria-labelledby="mobile-payment-plan-title"
          sx={{
            p: 2,
            borderRadius: "20.6px",
            bgcolor: alpha(brand.color.primary, 0.08),
            border: `1px solid ${alpha(brand.color.primary, 0.25)}`,
          }}
        >
          <Typography
            component="h2"
            id="mobile-payment-plan-title"
            sx={{ color: brand.color.primary, fontSize: "0.8125rem", fontWeight: 700, mb: 0.5 }}
          >
            {isTcp ? "Resumen de línea TCP" : "Plan de financiamiento generado"}
          </Typography>
          {isTcp ? (
            <Typography sx={{ color: "#0B1141", fontSize: "0.8125rem", lineHeight: 1.45 }}>
              Tu corte mensual es el día 14 y puedes pagar hasta el día 21 de cada mes para mantener tu línea activa.
            </Typography>
          ) : (
            <Stack spacing={0.35}>
              <Typography sx={{ color: "#0B1141", fontSize: "0.8125rem", fontWeight: 600, lineHeight: 1.45 }}>
                {financing.installmentCount}{" "}
                {financing.installmentCount === 1 ? "cuota" : "cuotas"}
                {firstInstallment
                  ? ` de ${formatBsAmount(firstInstallment.amountBs)} · Vence ${formatDueDate(firstInstallment.dueDate)}`
                  : ` · Plazo total de ${financing.totalTermDays} días`}
              </Typography>
              {financing.interestFreeDays > 0 && (
                <Typography sx={{ color: "#4B5563", fontSize: "0.75rem", lineHeight: 1.4 }}>
                  Incluye {financing.interestFreeDays}{" "}
                  {financing.interestFreeDays === 1 ? "día" : "días"} sin intereses.
                </Typography>
              )}
            </Stack>
          )}
        </Box>

        <Box
          sx={{
            position: { xs: "sticky", md: "static" },
            zIndex: 2,
            bottom: {
              xs: `calc(${APP_BOTTOM_NAVIGATION_HEIGHT}px + env(safe-area-inset-bottom))`,
              md: "auto",
            },
            mt: "auto",
            pt: 1.5,
            pb: 2,
            bgcolor: brand.color.surfaceTint,
          }}
        >
          {isSubmitting && (
            <Stack
              aria-live="polite"
              role="status"
              direction="row"
              spacing={1}
              sx={{
                mb: 1.5,
                alignItems: "center",
                justifyContent: "center",
                p: 1.25,
                borderRadius: "14px",
                bgcolor: alpha(brand.color.primary, 0.1),
              }}
            >
              <CircularProgress aria-hidden="true" size={20} />
              <Typography sx={{ color: "#0B1141", fontSize: "0.875rem", fontWeight: 600 }}>
                Confirmando transferencia…
              </Typography>
            </Stack>
          )}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 1.5,
            }}
          >
            <Button
              disabled={isSubmitting}
              fullWidth
              onClick={onBack}
              sx={{
                borderRadius: "40px",
                minHeight: 54,
                bgcolor: "common.white",
                color: brand.color.primary,
                border: "1.5px solid #E2E5F2",
                fontSize: "1rem",
                fontWeight: 700,
                textTransform: "none",
                "&:hover": {
                  bgcolor: "#F8FAFC",
                  borderColor: brand.color.primary,
                },
              }}
              type="button"
              variant="outlined"
            >
              Cancelar
            </Button>
            <Button
              disabled={isSubmitting}
              fullWidth
              onClick={onConfirm}
              sx={{
                borderRadius: "40px",
                minHeight: 54,
                fontSize: "1rem",
                fontWeight: 700,
                textTransform: "none",
                boxShadow: "none",
              }}
              type="button"
              variant="contained"
            >
              {isSubmitting ? "Enviando…" : "Aceptar"}
            </Button>
          </Box>
        </Box>
      </Stack>
    </Box>
  );
}
