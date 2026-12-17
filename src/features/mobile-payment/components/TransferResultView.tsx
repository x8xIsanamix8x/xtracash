"use client";

import { useState, type Ref } from "react";
import {
  AccessTimeRounded,
  AddCircleOutlineRounded,
  CheckRounded,
  CloseRounded,
  ContentCopyRounded,
  InfoRounded,
  ShareOutlined,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Stack,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";

import { useBrandTheme } from "@/theme/BrandThemeProvider";
import {
  formatDocument,
  formatMinorUnits,
  formatTransactionDate,
  maskPhone,
  normalizeVenezuelanPhone,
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

function formatReceiptPhone(phone: string): string {
  if (phone.includes("*")) return phone;
  const normalized = normalizeVenezuelanPhone(phone);
  if (normalized.length === 11) {
    return `${normalized.slice(0, 4)}-${normalized.slice(4, 7)}-${normalized.slice(7)}`;
  }
  return maskPhone(phone);
}

function ResultRow({ label, value, highlightColor }: ResultRowProps) {
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: "center",
        justifyContent: "space-between",
        gap: 2,
        py: "7px",
      }}
    >
      <Typography sx={{ color: "#64748B", fontSize: "12px", fontWeight: 400, letterSpacing: "-0.07px", flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        sx={{
          color: highlightColor ?? "#0B1141",
          fontSize: "12px",
          fontWeight: 600,
          letterSpacing: "-0.07px",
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
  const phoneLabel = formatReceiptPhone(result.phone);
  const sentAmountLabel = formatMinorUnits(sentMinorUnits(result));
  const originLabel = companyName?.trim() || brand.logo.appName || "Impúlsate";
  const bankLabel = result.bankCode
    ? `${result.bankCode} · ${result.bankName}`
    : result.bankName;

  const presentation = result.status === "success"
    ? {
        title: "¡Listo! Tu pago fue exitoso",
        color: "#10B981",
        Icon: CheckRounded,
        role: "status" as const,
      }
    : result.status === "processing"
      ? {
          title: "Pago en proceso",
          color: "#E9A800",
          Icon: AccessTimeRounded,
          role: "status" as const,
        }
      : {
          title: "No se pudo realizar el envío",
          color: "#EF4444",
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
      `Beneficiario: ${result.beneficiaryName} · ${phoneLabel}`,
      `Documento: ${formatDocument(result.documentType, result.documentNumber)}`,
      `Banco: ${bankLabel}`,
      result.bankReference ? `Referencia: ${result.bankReference}` : null,
      transactionDateLabel ? `Fecha: ${transactionDateLabel.date} · ${transactionDateLabel.time}` : null,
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
      sx={{ flex: 1, display: "flex", flexDirection: "column", pb: 2 }}
    >
      <Stack
        aria-live={result.status === "rejected" ? "assertive" : "polite"}
        role={presentation.role}
        sx={{ flex: 1, alignItems: "center", textAlign: "center" }}
      >
        <Stack spacing="8px" sx={{ alignItems: "center", pt: "8px", width: "100%" }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 56,
              height: 56,
              display: "grid",
              placeItems: "center",
              borderRadius: "50%",
              bgcolor: presentation.color,
              color: "common.white",
            }}
          >
            <StatusIcon sx={{ width: 32, height: 32 }} />
          </Box>

          <Typography
            component="h1"
            id="mobile-payment-result-title"
            ref={titleRef}
            tabIndex={-1}
            sx={{
              color: "#0B1141",
              fontSize: "22px",
              fontWeight: 700,
              letterSpacing: "-0.13px",
              lineHeight: 1.25,
            }}
          >
            {presentation.title}
          </Typography>

          {result.status !== "rejected" && (
            <Typography
              sx={{
                color: brand.color.primary,
                fontSize: "30px",
                fontWeight: 700,
                letterSpacing: "-0.17px",
                lineHeight: 1.15,
              }}
            >
              {sentAmountLabel}
            </Typography>
          )}
        </Stack>

        {result.status === "rejected" ? (
          <Box
            sx={{
              width: "100%",
              mt: "20px",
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
              mt: "20px",
              px: "18px",
              py: "14px",
              borderRadius: "20.6px",
              bgcolor: "common.white",
              border: "1px solid #E2E5F2",
              textAlign: "left",
            }}
          >
            <Stack
              direction="row"
              sx={{
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.5,
                pl: "12px",
                pr: "10px",
                py: "10px",
                mb: "4px",
                borderRadius: "14px",
                bgcolor: alpha(brand.color.primary, 0.09),
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ color: "#64748B", fontSize: "11px", fontWeight: 500 }}>
                  Nro. de referencia
                </Typography>
                <Typography
                  sx={{
                    mt: "2px",
                    color: "#0B1141",
                    fontSize: "16px",
                    fontWeight: 700,
                    letterSpacing: "-0.09px",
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
                    borderRadius: "12px",
                    px: "12px",
                    py: "7px",
                    bgcolor: "common.white",
                    color: brand.color.primary,
                    fontSize: "12px",
                    fontWeight: 700,
                    textTransform: "none",
                    transition: "transform 140ms ease, box-shadow 140ms ease, background-color 140ms ease",
                    "&:hover": {
                      bgcolor: "#F8F9FF",
                      transform: "translateY(-1px)",
                      boxShadow: "0 3px 8px rgba(39, 81, 230, 0.14)",
                    },
                  }}
                  type="button"
                  variant="text"
                >
                  {copiedRef ? "Copiado" : "Copiar"}
                </Button>
              )}
            </Stack>

            <Box>
              <ResultRow
                label="Fecha y hora"
                value={transactionDateLabel
                  ? `${transactionDateLabel.date} · ${transactionDateLabel.time}`
                  : "Pendiente de confirmación"}
              />
              <ResultRow
                label="Beneficiario"
                value={`${result.beneficiaryName} · ${phoneLabel}`}
              />
              <ResultRow
                label="Documento"
                value={formatDocument(result.documentType, result.documentNumber)}
              />
              <ResultRow label="Banco destino" value={bankLabel} />
              <ResultRow label="Origen" value={`Disponible ${originLabel}`} />
              {planSummary && (
                <ResultRow
                  highlightColor="#067647"
                  label="Plan generado"
                  value={planSummary}
                />
              )}
            </Box>
          </Box>
        )}

        {result.status === "processing" && (
          <Typography sx={{ mt: 1.5, px: 1, color: "#64748B", fontSize: "0.75rem" }}>
            No realices nuevamente el pago mientras confirmamos el resultado.
          </Typography>
        )}

        <Stack spacing="10px" sx={{ width: "100%", mt: "auto", pt: 3, alignItems: "center" }}>
          {result.status === "success" ? (
            <>
              <Button
                fullWidth
                onClick={() => { void shareReceipt(); }}
                startIcon={<ShareOutlined sx={{ fontSize: 19 }} />}
                sx={{
                  height: 59,
                  minHeight: 59,
                  borderRadius: "40px",
                  bgcolor: "common.white",
                  color: brand.color.primary,
                  border: "1.5px solid #E2E5F2",
                  fontSize: "18px",
                  fontWeight: 700,
                  letterSpacing: "-0.35px",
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
                {sharedFeedback ? "Comprobante copiado" : "Compartir"}
              </Button>
              <Button
                fullWidth
                onClick={onNewPayment ?? onBackHome}
                startIcon={<AddCircleOutlineRounded sx={{ fontSize: 20 }} />}
                sx={{
                  height: 59,
                  minHeight: 59,
                  borderRadius: "40px",
                  bgcolor: brand.color.primary,
                  color: "common.white",
                  fontSize: "18px",
                  fontWeight: 700,
                  letterSpacing: "-0.35px",
                  textTransform: "none",
                  boxShadow: `0px 1px 2px 0px ${alpha(brand.color.primary, 0.24)}`,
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
                Nuevo pago
              </Button>
              {onViewInstallments && (
                <Button
                  onClick={onViewInstallments}
                  sx={{
                    mt: 0.25,
                    px: 1.5,
                    py: 0.5,
                    borderRadius: "10px",
                    color: brand.color.primary,
                    fontSize: "13px",
                    fontWeight: 600,
                    textTransform: "none",
                    "&:hover": {
                      bgcolor: alpha(brand.color.primary, 0.08),
                      textDecoration: "underline",
                    },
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
                height: 59,
                minHeight: 59,
                borderRadius: "40px",
                fontSize: "18px",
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
