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

function formatDisplayPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return phone;
}

function ReviewRow({ label, value, strong = false }: ReviewRowProps) {
  return (
    <Stack
      component="div"
      direction="row"
      sx={{
        alignItems: "center",
        justifyContent: "space-between",
        gap: 2,
        py: "7px",
      }}
    >
      <Typography
        component="dt"
        sx={{
          color: "#64748B",
          fontSize: "12px",
          fontWeight: strong ? 600 : 400,
          letterSpacing: "-0.07px",
        }}
      >
        {label}
      </Typography>
      <Typography
        component="dd"
        sx={{
          m: 0,
          color: "#0B1141",
          fontSize: "12px",
          fontWeight: strong ? 700 : 600,
          letterSpacing: "-0.07px",
          textAlign: "right",
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

const longDueDateFormatter = new Intl.DateTimeFormat("es-VE", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

function formatLongDueDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return Number.isNaN(date.getTime()) ? value : longDueDateFormatter.format(date);
}

function formatCadenceLabel(paymentEveryDays: number): string {
  if (paymentEveryDays === 14 || paymentEveryDays === 15) return "quincenales";
  if (paymentEveryDays === 30 || paymentEveryDays === 31) return "mensuales";
  if (paymentEveryDays === 7) return "semanales";
  return `cada ${paymentEveryDays} días`;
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

  const cadenceWord = formatCadenceLabel(financing.paymentEveryDays);
  const planDescription = isTcp
    ? "Tu corte mensual es el día 14 y puedes pagar hasta el día 21 de cada mes para mantener tu línea activa."
    : [
        `${financing.installmentCount} ${financing.installmentCount === 1 ? "cuota" : `cuotas ${cadenceWord}`}`
        + (firstInstallment ? ` de ${formatBsAmount(firstInstallment.amountBs)}` : "")
        + (financing.interestFreeDays > 0
          ? ` (${financing.interestFreeDays} ${financing.interestFreeDays === 1 ? "día" : "días"} sin intereses).`
          : "."),
        firstInstallment ? `Primera cuota: ${formatLongDueDate(firstInstallment.dueDate)}.` : null,
      ].filter(Boolean).join(" ");

  return (
    <Box
      aria-busy={isSubmitting}
      sx={{ flex: 1, display: "flex", flexDirection: "column" }}
    >
      <Stack spacing="10px" sx={{ flex: 1 }}>
        <PrimaryFinancialCard labelledBy="mobile-payment-total-title">
          <Stack spacing="6px" sx={{ alignItems: "center", textAlign: "center" }}>
            <Typography
              id="mobile-payment-total-title"
              sx={{ color: "#E9EFFF", fontSize: "13px", fontWeight: 500, letterSpacing: "-0.08px" }}
            >
              ¿Confirmas enviar este Pago Móvil?
            </Typography>
            <Typography
              sx={{
                fontSize: "clamp(1.875rem, 8.5vw, 34px)",
                fontWeight: 700,
                letterSpacing: "-0.2px",
                lineHeight: 1.15,
                overflowWrap: "anywhere",
              }}
            >
              {displayAmount}
            </Typography>
            <Typography
              sx={{ color: "common.white", fontSize: "14px", fontWeight: 600, letterSpacing: "-0.08px" }}
            >
              a {recipient.name} · {formatDisplayPhone(recipient.phone)}
            </Typography>
          </Stack>
        </PrimaryFinancialCard>

        <Box
          sx={{
            px: "18px",
            py: "14px",
            borderRadius: "20.6px",
            bgcolor: "common.white",
            border: "1px solid #E2E5F2",
          }}
        >
          <Box component="dl" sx={{ m: 0 }}>
            <ReviewRow label="Origen" value={`Línea disponible ${originLabel}`} />
            <ReviewRow
              label="Documento de identidad"
              value={formatDocument(recipient.documentType, recipient.documentNumber)}
            />
            <ReviewRow label="Banco destino" value={`${bank.code} · ${bank.name}`} />
            <ReviewRow label="Concepto" value={conceptDisplay} />
          </Box>

          {!isLaMundial && (
            <>
              <Divider sx={{ my: 1, borderColor: "#EEF0F6" }} />
              <Box component="dl" sx={{ m: 0 }}>
                <ReviewRow label={isTcp ? "Comisión (en cuotas)" : "Comisión"} value={feeLabel} />
                <ReviewRow label="Total a descontar" strong value={totalLabel} />
              </Box>
            </>
          )}

          {recipient.saveToDirectory && (
            <Typography sx={{ mt: 1, color: "#64748B", fontSize: "11px" }}>
              Se guardará en tu directorio como “{recipient.name}” al completarse el pago.
            </Typography>
          )}
        </Box>

        <Box
          component="section"
          aria-labelledby="mobile-payment-plan-title"
          sx={{
            px: "16px",
            py: "14px",
            borderRadius: "20.6px",
            bgcolor: alpha(brand.color.primary, 0.09),
            border: `1px solid ${alpha(brand.color.primary, 0.25)}`,
          }}
        >
          <Typography
            component="h2"
            id="mobile-payment-plan-title"
            sx={{ color: "#0B1141", fontSize: "13px", fontWeight: 700, letterSpacing: "-0.08px", mb: "4px" }}
          >
            {isTcp ? "Resumen de línea TCP" : "Plan de financiamiento generado"}
          </Typography>
          <Typography sx={{ color: "#64748B", fontSize: "12px", fontWeight: 400, lineHeight: 1.45 }}>
            {planDescription}
          </Typography>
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
            pt: 2,
            pb: 2,
            bgcolor: "transparent",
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

          {/* Botones apilados full-width de 59px como en Figma 04_verificar_operacion */}
          <Stack spacing="12px">
            <Button
              disabled={isSubmitting}
              fullWidth
              onClick={onBack}
              sx={{
                height: 59,
                minHeight: 59,
                borderRadius: "40px",
                bgcolor: "common.white",
                color: brand.color.primary,
                border: "1.5px solid #E2E5F2",
                fontSize: "18px",
                fontWeight: 700,
                textTransform: "none",
                transition: "border-color 150ms ease, background-color 150ms ease, transform 150ms ease",
                "&:hover": {
                  bgcolor: "#F7F8FF",
                  borderColor: brand.color.primary,
                  transform: "translateY(-1px)",
                },
                "&:active": {
                  transform: "translateY(0)",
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
                height: 59,
                minHeight: 59,
                borderRadius: "40px",
                bgcolor: brand.color.primary,
                color: "common.white",
                border: "0.75px solid rgba(255, 255, 255, 0.35)",
                boxShadow: `0px 1px 2px 0px ${alpha(brand.color.primary, 0.24)}, 0px 0px 0px 1px ${brand.color.primary}`,
                fontSize: "18px",
                fontWeight: 700,
                letterSpacing: "-0.35px",
                textTransform: "none",
                transition: "transform 150ms ease, box-shadow 150ms ease, filter 150ms ease",
                "&:hover": {
                  bgcolor: brand.color.primary,
                  filter: "brightness(0.95)",
                  transform: "translateY(-1px)",
                  boxShadow: `0px 8px 20px ${alpha(brand.color.primary, 0.3)}`,
                },
                "&:active": {
                  transform: "translateY(0)",
                },
              }}
              type="button"
              variant="contained"
            >
              {isSubmitting ? "Enviando…" : "Aceptar"}
            </Button>
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
}
