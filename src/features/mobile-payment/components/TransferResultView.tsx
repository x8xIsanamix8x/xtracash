"use client";

import { useState, type Ref } from "react";
import {
  AccessTimeRounded,
  CheckRounded,
  CloseRounded,
  ContentCopyRounded,
  InfoRounded,
  ShareRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";

import { useBrandTheme } from "@/theme/BrandThemeProvider";
import {
  formatDocument,
  formatMinorUnits,
  formatPercentage,
  formatTransactionDate,
  maskPhone,
  sentMinorUnits,
} from "../format";
import type { TransferResult } from "../types";

type TransferResultViewProps = Readonly<{
  companyName?: string;
  planSummary?: string | null;
  result: TransferResult;
  titleRef: Ref<HTMLHeadingElement>;
  onBackHome: () => void;
  onNewPayment?: () => void;
  onViewInstallments?: () => void;
}>;

type ResultRowProps = Readonly<{
  label: string;
  value: string;
  highlightColor?: string;
}>;

function ResultRow({ label, value, highlightColor }: ResultRowProps) {
  return (
    <Stack
      direction="row"
      sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 2 }}
    >
      <Typography sx={{ color: "#64748B", fontSize: "0.8125rem", fontWeight: 500, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        sx={{
          color: highlightColor ?? "#0B1141",
          fontSize: "0.8125rem",
          fontWeight: highlightColor ? 700 : 600,
          overflowWrap: "anywhere",
          textAlign: "right",
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

export function TransferResultView({
  companyName,
  planSummary = null,
  result,
  titleRef,
  onBackHome,
  onNewPayment,
  onViewInstallments,
}: TransferResultViewProps) {
  const { brand } = useBrandTheme();
  const [copiedRef, setCopiedRef] = useState(false);
  const [sharedFeedback, setSharedFeedback] = useState(false);

  const transactionDateLabel = result.transactionDate
    ? formatTransactionDate(result.transactionDate)
    : null;
  const phoneLabel = result.phone.includes("*")
    ? result.phone
    : maskPhone(result.phone);
  const sentAmountLabel = formatMinorUnits(sentMinorUnits(result));
  const originLabel = companyName?.trim() || brand.logo.appName || "Impúlsate";

  const presentation = result.status === "success"
    ? {
        title: "¡Listo! Tu pago fue exitoso",
        color: "#12B76A",
        softColor: "#E9FCF2",
        Icon: CheckRounded,
        role: "status" as const,
      }
    : result.status === "processing"
      ? {
          title: "Pago en proceso",
          color: "#E9A800",
          softColor: "#FFF5D6",
          Icon: AccessTimeRounded,
          role: "status" as const,
        }
      : {
          title: "No se pudo realizar el envío",
          color: "#EF4444",
          softColor: "#FEE2E2",
          Icon: CloseRounded,
          role: "alert" as const,
        };
  const StatusIcon = presentation.Icon;

  const copyReference = async () => {
    if (!result.bankReference) return;
    try {
      await navigator.clipboard.writeText(result.bankReference);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  const shareReceipt = async () => {
    const receiptText = [
      `Comprobante de Pago Móvil · ${originLabel}`,
      `Monto: ${sentAmountLabel}`,
      `Beneficiario: ${result.beneficiaryName}`,
      `Documento: ${formatDocument(result.documentType, result.documentNumber)}`,
      `Banco: ${result.bankName}`,
      result.bankReference ? `Referencia: ${result.bankReference}` : null,
      transactionDateLabel ? `Fecha: ${transactionDateLabel.date} ${transactionDateLabel.time}` : null,
    ].filter(Boolean).join("\n");

    try {
      if (navigator.share) {
        await navigator.share({
          title: `Comprobante Pago Móvil ${originLabel}`,
          text: receiptText,
        });
        return;
      }
      await navigator.clipboard.writeText(receiptText);
      setSharedFeedback(true);
      window.setTimeout(() => setSharedFeedback(false), 2200);
    } catch {
      // User cancelled share or clipboard unavailable.
    }
  };

  return (
    <Box
      component="section"
      aria-labelledby="mobile-payment-result-title"
      sx={{ flex: 1, display: "flex", flexDirection: "column", pb: 2.5 }}
    >
      <Stack
        aria-live={result.status === "rejected" ? "assertive" : "polite"}
        role={presentation.role}
        sx={{ flex: 1, alignItems: "center", textAlign: "center" }}
      >
        <Box
          aria-hidden="true"
          sx={{
            width: 72,
            height: 72,
            display: "grid",
            placeItems: "center",
            borderRadius: "50%",
            bgcolor: presentation.softColor,
            border: `1.5px solid ${alpha(presentation.color, 0.28)}`,
          }}
        >
          <Box
            sx={{
              width: 52,
              height: 52,
              display: "grid",
              placeItems: "center",
              borderRadius: "50%",
              bgcolor: presentation.color,
              color: "common.white",
            }}
          >
            <StatusIcon sx={{ width: 30, height: 30 }} />
          </Box>
        </Box>

        <Typography
          component="h1"
          id="mobile-payment-result-title"
          ref={titleRef}
          tabIndex={-1}
          sx={{
            mt: 1.5,
            color: "#0B1141",
            fontSize: "1.375rem",
            fontWeight: 800,
            lineHeight: 1.2,
          }}
        >
          {presentation.title}
        </Typography>

        {result.status !== "rejected" && (
          <Typography
            sx={{
              mt: 0.75,
              color: brand.color.primary,
              fontSize: "1.875rem",
              fontWeight: 800,
              letterSpacing: "-0.025em",
              lineHeight: 1.15,
            }}
          >
            {sentAmountLabel}
          </Typography>
        )}

        {result.status === "rejected" ? (
          <Box
            sx={{
              width: "100%",
              mt: 2.5,
              p: 2.5,
              borderRadius: "20.6px",
              bgcolor: "common.white",
              border: "1px solid #E2E5F2",
            }}
          >
            <Stack spacing={1.25} sx={{ alignItems: "center" }}>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                <Typography sx={{ color: "#64748B", fontSize: "0.875rem", fontWeight: 600 }}>
                  Motivo
                </Typography>
                <InfoRounded color="primary" sx={{ fontSize: 17 }} />
              </Stack>
              <Typography sx={{ color: "#0B1141", fontSize: "1.125rem", fontWeight: 700 }}>
                Operación no completada
              </Typography>
              <Typography sx={{ color: "#64748B", maxWidth: 320, fontSize: "0.8125rem", lineHeight: 1.45 }}>
                {result.userMessage ?? "No pudimos confirmar el pago móvil. Inténtalo nuevamente más tarde."}
              </Typography>
            </Stack>
          </Box>
        ) : (
          <Box
            sx={{
              width: "100%",
              mt: 2,
              p: 2,
              borderRadius: "20.6px",
              bgcolor: "common.white",
              border: "1px solid #E2E5F2",
              boxShadow: "0 4px 16px rgba(11, 17, 65, 0.05)",
              textAlign: "left",
            }}
          >
            <Stack
              direction="row"
              sx={{
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.5,
                p: 1.5,
                mb: 2,
                borderRadius: "14px",
                bgcolor: alpha(brand.color.primary, 0.08),
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 600 }}>
                  Nro. de referencia
                </Typography>
                <Typography
                  sx={{
                    color: "#0B1141",
                    fontSize: "1rem",
                    fontWeight: 800,
                    letterSpacing: "0.02em",
                    overflowWrap: "anywhere",
                  }}
                >
                  {result.bankReference ?? "Pendiente"}
                </Typography>
              </Box>
              {result.bankReference && (
                <Button
                  onClick={() => { void copyReference(); }}
                  size="small"
                  startIcon={<ContentCopyRounded sx={{ fontSize: 15 }} />}
                  sx={{
                    flexShrink: 0,
                    borderRadius: "999px",
                    px: 1.5,
                    bgcolor: "common.white",
                    color: brand.color.primary,
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    textTransform: "none",
                    boxShadow: "0 1px 4px rgba(11, 17, 65, 0.08)",
                    "&:hover": { bgcolor: "#F8FAFC" },
                  }}
                  type="button"
                  variant="text"
                >
                  {copiedRef ? "Copiado" : "Copiar"}
                </Button>
              )}
            </Stack>

            <Stack spacing={1.1}>
              <ResultRow
                label="Fecha y hora"
                value={transactionDateLabel
                  ? `${transactionDateLabel.date} · ${transactionDateLabel.time}`
                  : "Pendiente de confirmación"}
              />
              <ResultRow label="Beneficiario" value={result.beneficiaryName} />
              <ResultRow
                label="Documento"
                value={formatDocument(result.documentType, result.documentNumber)}
              />
              <ResultRow label="Banco destino" value={result.bankName} />
              <ResultRow label="Teléfono" value={phoneLabel} />
              <ResultRow label="Origen" value={originLabel} />
              <Divider sx={{ my: 0.5, borderColor: "#EEF0F6" }} />
              <ResultRow
                label={`Comisión (${formatPercentage(result.feePercentage)})`}
                value={formatMinorUnits(result.feeMinorUnits)}
              />
              <ResultRow
                label="Total debitado"
                value={formatMinorUnits(result.totalMinorUnits)}
              />
              {planSummary && (
                <ResultRow
                  highlightColor="#067647"
                  label="Plan generado"
                  value={planSummary}
                />
              )}
            </Stack>
          </Box>
        )}

        {result.status === "processing" && (
          <Typography sx={{ mt: 1.5, px: 1, color: "#64748B", fontSize: "0.75rem" }}>
            No realices nuevamente el pago mientras confirmamos el resultado.
          </Typography>
        )}

        <Stack spacing={1.25} sx={{ width: "100%", mt: 2.5 }}>
          {result.status === "success" ? (
            <>
              <Button
                fullWidth
                onClick={() => { void shareReceipt(); }}
                startIcon={<ShareRounded />}
                sx={{
                  borderRadius: "40px",
                  minHeight: 52,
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
                {sharedFeedback ? "Comprobante copiado" : "Compartir"}
              </Button>
              <Button
                fullWidth
                onClick={onNewPayment ?? onBackHome}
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
                Nuevo pago
              </Button>
              {onViewInstallments && (
                <Button
                  fullWidth
                  onClick={onViewInstallments}
                  sx={{
                    mt: 0.25,
                    color: brand.color.primary,
                    fontSize: "0.875rem",
                    fontWeight: 700,
                    textTransform: "none",
                  }}
                  type="button"
                  variant="text"
                >
                  Ver este financiamiento en Mis Cuotas
                </Button>
              )}
            </>
          ) : (
            <Button
              fullWidth
              onClick={onBackHome}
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
              Volver al inicio
            </Button>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}
