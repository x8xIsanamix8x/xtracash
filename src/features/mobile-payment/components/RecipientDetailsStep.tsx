"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  AccountBoxOutlined,
  AssignmentOutlined,
  KeyboardArrowDownRounded,
  PersonOutlineRounded,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  InputBase,
  MenuItem,
  Select,
  Stack,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";

import { PrimaryFinancialCard } from "@/components/PrimaryFinancialCard";
import { useBrandTheme } from "@/theme/BrandThemeProvider";
import { getMobilePaymentRestrictionMessage } from "../accessStatus";
import {
  formatAmountInput,
  formatAmountOnBlur,
  formatBsAmount,
  formatDocument,
  getBank,
  parseAmountToMinorUnits,
} from "../format";
import type { MobilePaymentQuote } from "../services/mobilePayment";
import { maxPaymentConceptLength } from "../paymentPurpose";
import type {
  Bank,
  DetailsErrors,
  DetailsField,
  DirectoryContact,
  DocumentType,
  ManualRecipientData,
  MobilePaymentAccessStatus,
  PaymentIconId,
  RecipientMode,
} from "../types";
import { PaymentIconSelector } from "./PaymentIconSelector";

type RecipientDetailsStepProps = Readonly<{
  amount: string;
  accessStatus: MobilePaymentAccessStatus;
  isTcp: boolean;
  availableLabel: string;
  banks: readonly Bank[];
  concept: string;
  contacts: readonly DirectoryContact[];
  errors: DetailsErrors;
  focusField: DetailsField | null;
  focusRequest: number;
  isSubmitting: boolean;
  isPreview: boolean;
  isLoadingSelfProfile: boolean;
  isQuoting?: boolean;
  liveQuote?: MobilePaymentQuote | null;
  manualRecipient: ManualRecipientData;
  quoteError?: string | null;
  recipientMode: RecipientMode;
  selectedContact: DirectoryContact | null;
  selectedIcon: PaymentIconId | null;
  selfDisplayName: string;
  submitError: string;
  onAmountChange: (value: string, minorUnits: number | null) => void;
  onChangeRecipient: () => void;
  onConceptChange: (value: string) => void;
  onContinue: () => void;
  onManualChange: (
    field: keyof ManualRecipientData,
    value: string | boolean,
  ) => void;
  onOpenDirectory: () => void;
  onPasteData: () => void;
  onSelectSelf: () => void;
  onSelectIcon: (icon: PaymentIconId | null) => void;
}>;

function formatDocumentDigitsInput(digits: string): string {
  const clean = digits.replace(/\D/g, "").slice(0, 9);
  if (!clean) return "";
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatPhoneDigitsInput(digits: string): string {
  const clean = digits.replace(/\D/g, "").slice(0, 11);
  if (clean.length <= 4) return clean;
  if (clean.length <= 7) return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  return `${clean.slice(0, 4)}-${clean.slice(4, 7)}-${clean.slice(7)}`;
}

function computeCaretAfterFormatting(
  rawValue: string,
  rawCaret: number,
  formattedValue: string,
): number {
  const leftSlice = rawValue.slice(0, rawCaret);
  const digitsBefore = leftSlice.replace(/\D/g, "").length;
  const hadDecimalBefore = leftSlice.includes(",")
    || (formattedValue.includes(",") && leftSlice.includes("."));

  if (digitsBefore === 0 && !hadDecimalBefore) {
    return 0;
  }

  let seenDigits = 0;
  let passedComma = false;

  for (let i = 0; i < formattedValue.length; i += 1) {
    const ch = formattedValue[i];
    if (ch === ",") {
      passedComma = true;
      if (hadDecimalBefore && seenDigits >= digitsBefore) {
        return i + 1;
      }
    } else if (/\d/.test(ch)) {
      seenDigits += 1;
      if (seenDigits === digitsBefore) {
        if (hadDecimalBefore && !passedComma) {
          const commaPos = formattedValue.indexOf(",", i + 1);
          if (commaPos !== -1) return commaPos + 1;
        }
        return i + 1;
      }
    }
  }

  return formattedValue.length;
}

const interactiveFieldSx = (hasError: boolean, primaryColor: string, radius = "16px") => ({
  height: 62,
  px: "18px",
  py: "10px",
  borderRadius: radius,
  bgcolor: "common.white",
  border: "1px solid",
  borderColor: hasError ? "error.main" : "#E2E5F2",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  transition: "border-color 160ms ease, box-shadow 160ms ease, background-color 160ms ease",
  "&:hover": {
    borderColor: hasError ? "error.main" : "#B8C1DC",
  },
  "&:focus-within": {
    borderColor: hasError ? "error.main" : primaryColor,
    boxShadow: hasError
      ? "0 0 0 3px rgba(239, 68, 68, 0.12)"
      : `0 0 0 3px ${alpha(primaryColor, 0.12)}`,
  },
});

function SummaryRow({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1.5,
        py: "7px",
      }}
    >
      <Typography sx={{ color: "#64748B", fontSize: "12px", fontWeight: 400, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        sx={{
          color: "#0B1141",
          fontSize: "12px",
          fontWeight: 600,
          textAlign: "right",
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

export function RecipientDetailsStep({
  amount,
  accessStatus,
  isTcp,
  availableLabel,
  banks,
  concept,
  errors,
  focusField,
  focusRequest,
  isSubmitting,
  isPreview,
  isLoadingSelfProfile,
  isQuoting = false,
  liveQuote = null,
  manualRecipient,
  quoteError = null,
  recipientMode,
  selectedContact,
  selectedIcon,
  selfDisplayName,
  submitError,
  onAmountChange,
  onChangeRecipient,
  onConceptChange,
  onContinue,
  onManualChange,
  onOpenDirectory,
  onPasteData,
  onSelectSelf,
  onSelectIcon,
}: RecipientDetailsStepProps) {
  const { brand } = useBrandTheme();
  const [isEditingSelfBank, setIsEditingSelfBank] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const bankRef = useRef<HTMLDivElement>(null);
  const documentRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const restrictionMessage = getMobilePaymentRestrictionMessage(accessStatus);
  const recipientBank = getBank(banks, manualRecipient.bankCode);
  const selectedContactBank = selectedContact ? getBank(banks, selectedContact.bankCode) : undefined;
  const isSelectedCardMode = (recipientMode === "directory" && selectedContact !== null)
    || recipientMode === "self";

  const amountMinorUnits = parseAmountToMinorUnits(amount);
  const hasAmount = amountMinorUnits !== null && amountMinorUnits > 0;
  const isRecipientComplete = recipientMode === "directory"
    ? selectedContact !== null
    : recipientMode === "self"
      ? Boolean(manualRecipient.bankCode && manualRecipient.documentNumber && manualRecipient.phone)
      : Boolean(
          manualRecipient.bankCode
          && manualRecipient.documentNumber.trim().length >= 6
          && manualRecipient.phone.trim().length === 11
          && (!manualRecipient.saveToDirectory || manualRecipient.name.trim().length > 0),
        );
  const canSubmit = accessStatus === "active" && !isSubmitting && hasAmount && isRecipientComplete;

  useEffect(() => {
    if (focusField === null) return;

    const animationFrame = window.requestAnimationFrame(() => {
      if (focusField === "amount") amountRef.current?.focus();
      if (focusField === "bankCode") {
        if (recipientMode === "self") setIsEditingSelfBank(true);
        bankRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      if (focusField === "documentNumber") documentRef.current?.focus();
      if (focusField === "phone") phoneRef.current?.focus();
      if (focusField === "name") nameRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(animationFrame);
  }, [focusField, focusRequest, recipientMode]);

  const submitDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (accessStatus === "active") onContinue();
  };

  const updateAmount = (
    rawValue: string,
    input: HTMLInputElement | HTMLTextAreaElement,
  ) => {
    const selectionStart = input.selectionStart ?? rawValue.length;
    const formattedValue = formatAmountInput(rawValue, amount);
    onAmountChange(formattedValue, parseAmountToMinorUnits(formattedValue));

    window.requestAnimationFrame(() => {
      const nextCaret = computeCaretAfterFormatting(rawValue, selectionStart, formattedValue);
      input.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleAmountFocus = () => {
    if (amount.endsWith(",00")) {
      const unwrapped = amount.slice(0, -3);
      onAmountChange(unwrapped, parseAmountToMinorUnits(unwrapped));
    }
  };

  const completeAmountFormat = () => {
    const formattedValue = formatAmountOnBlur(amount);
    onAmountChange(formattedValue, parseAmountToMinorUnits(formattedValue));
  };

  const estimatedPlanText = (() => {
    if (isTcp) {
      return "Línea TCP · Corte mensual el día 14";
    }
    if (quoteError) {
      return quoteError;
    }
    if (isQuoting) {
      return "Calculando plan estimado…";
    }
    if (liveQuote && liveQuote.level > 0 && liveQuote.installmentCount > 0) {
      const cadence = liveQuote.paymentEveryDays === 14 || liveQuote.paymentEveryDays === 15
        ? "quincenales"
        : liveQuote.paymentEveryDays === 30 || liveQuote.paymentEveryDays === 31
          ? "mensuales"
          : liveQuote.paymentEveryDays === 7
            ? "semanales"
            : `cada ${liveQuote.paymentEveryDays} días`;
      const countText = liveQuote.installmentCount === 1
        ? "1 cuota"
        : `${liveQuote.installmentCount} cuotas ${cadence}`;
      const amountPart = liveQuote.installmentAmountBs
        ? ` de ${formatBsAmount(liveQuote.installmentAmountBs)}`
        : "";
      return `Plan estimado: ${countText}${amountPart}`;
    }
    return hasAmount
      ? "Plan estimado: verás tus cuotas exactas al revisar"
      : "Ingresa un monto para estimar tu plan de cuotas";
  })();

  const estimatedPlanColor = quoteError ? "error.main" : "#067647";

  const quickActions = [
    {
      id: "self",
      label: "A mi cuenta",
      active: recipientMode === "self",
      disabled: isSubmitting || isLoadingSelfProfile,
      icon: <PersonOutlineRounded sx={{ fontSize: 24 }} />,
      onClick: () => {
        setIsEditingSelfBank(false);
        onSelectSelf();
      },
    },
    {
      id: "contacts",
      label: "Contactos",
      active: recipientMode === "directory",
      disabled: isSubmitting,
      icon: <AccountBoxOutlined sx={{ fontSize: 23 }} />,
      onClick: onOpenDirectory,
    },
    {
      id: "paste",
      label: "Pegar datos",
      active: false,
      disabled: isSubmitting,
      icon: <AssignmentOutlined sx={{ fontSize: 23 }} />,
      onClick: onPasteData,
    },
  ];

  const bankSelectField = (
    <Box ref={bankRef}>
      <Box sx={interactiveFieldSx(Boolean(errors.bankCode), brand.color.primary)}>
        <Typography
          component="label"
          htmlFor="mobile-payment-bank"
          sx={{ color: "#4B5563", fontSize: "12px", fontWeight: 500, lineHeight: 1.2 }}
        >
          Banco destino
        </Typography>
        <Select
          IconComponent={KeyboardArrowDownRounded}
          disabled={isSubmitting}
          displayEmpty
          fullWidth
          id="mobile-payment-bank"
          name="bankCode"
          onChange={(event) => {
            onManualChange("bankCode", String(event.target.value));
            setIsEditingSelfBank(false);
          }}
          renderValue={(selected) => {
            if (!selected) {
              return (
                <Typography component="span" sx={{ color: "#7C8696", fontSize: "16px", fontWeight: 400 }}>
                  Selecciona un banco
                </Typography>
              );
            }
            const bank = getBank(banks, String(selected));
            return bank ? `${bank.code} · ${bank.name}` : String(selected);
          }}
          sx={{
            mt: "2px",
            color: "#111827",
            fontSize: "16px",
            fontWeight: 600,
            "& .MuiSelect-select": { p: 0, pr: "26px !important", lineHeight: 1.3 },
            "& .MuiSelect-icon": { color: "#64748B", fontSize: 20, right: -2 },
            "& .MuiOutlinedInput-notchedOutline": { border: "none" },
          }}
          value={manualRecipient.bankCode}
          variant="outlined"
        >
          {banks.map((bank) => (
            <MenuItem key={bank.code} value={bank.code}>
              {bank.code} · {bank.name}
            </MenuItem>
          ))}
        </Select>
      </Box>
      {errors.bankCode && (
        <Typography color="error" role="alert" sx={{ display: "block", mt: 0.5, px: 1 }} variant="caption">
          {errors.bankCode}
        </Typography>
      )}
    </Box>
  );

  return (
    <Box
      component="form"
      noValidate
      onSubmit={submitDetails}
      sx={{ flex: 1, display: "flex", flexDirection: "column", pb: 2 }}
    >
      <Stack spacing="20px" sx={{ flex: 1 }}>
        {accessStatus !== "active" && (
          <PrimaryFinancialCard labelledBy="mobile-payment-available-title">
            <Stack spacing={0.5} sx={{ alignItems: "flex-start", textAlign: "left" }}>
              <Typography id="mobile-payment-available-title" sx={{ fontSize: "0.875rem", fontWeight: 700 }}>
                {accessStatus === "suspended" ? "Suspendido" : "Bloqueado"}
              </Typography>
              <Typography sx={{ fontSize: "1.5rem", fontWeight: 800 }}>
                {availableLabel}
              </Typography>
            </Stack>
          </PrimaryFinancialCard>
        )}

        {restrictionMessage && (
          <Alert aria-live="assertive" role="alert" severity={accessStatus === "blocked" ? "error" : "warning"} sx={{ borderRadius: "16px" }}>
            {restrictionMessage}
          </Alert>
        )}

        {/* InputMontoBs — siempre arriba, igual que en Figma 01, 02 y 03 */}
        <Box>
          <Box
            sx={{
              ...interactiveFieldSx(Boolean(errors.amount), brand.color.primary, "20.6px"),
              borderColor: errors.amount ? "error.main" : "#DADEE9",
            }}
          >
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
              <Typography
                component="label"
                htmlFor="mobile-payment-amount"
                sx={{ display: "block", color: "#4B5563", fontSize: "12px", fontWeight: 500, lineHeight: 1.2 }}
              >
                Monto a enviar (Bs.)
              </Typography>
              {isPreview && (
                <Typography sx={{ color: brand.color.primary, fontSize: "11px", fontWeight: 600 }}>
                  Vista previa
                </Typography>
              )}
            </Stack>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "baseline", mt: "2px" }}>
              <Typography
                component="span"
                sx={{
                  color: amount ? "#111827" : "#7C8696",
                  fontSize: "16px",
                  fontWeight: amount ? 600 : 400,
                  flexShrink: 0,
                  transition: "color 120ms ease",
                }}
              >
                Bs.
              </Typography>
              <InputBase
                disabled={isSubmitting}
                fullWidth
                id="mobile-payment-amount"
                inputProps={{ inputMode: "decimal", "aria-label": "Monto a enviar en bolívares" }}
                inputRef={amountRef}
                name="amount"
                onBlur={completeAmountFormat}
                onChange={(event) => updateAmount(event.target.value, event.target)}
                onFocus={handleAmountFocus}
                placeholder="0,00"
                sx={{
                  color: "#111827",
                  fontSize: "16px",
                  fontWeight: 600,
                  "& input": { p: 0, lineHeight: 1.3 },
                  "& input::placeholder": {
                    color: "#7C8696",
                    fontWeight: 400,
                    opacity: 1,
                  },
                }}
                value={amount}
              />
            </Stack>
          </Box>
          {errors.amount && (
            <Typography color="error" role="alert" sx={{ display: "block", mt: 0.5, px: 1 }} variant="caption">
              {errors.amount}
            </Typography>
          )}
        </Box>

        {/* 3 Accesos rápidos circulares (64×64) */}
        <Box
          aria-label="Accesos rápidos de Pago Móvil"
          role="group"
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-around",
            width: "100%",
          }}
        >
          {quickActions.map((action) => (
            <Button
              aria-pressed={action.active}
              disabled={action.disabled}
              disableRipple
              key={action.id}
              onClick={action.onClick}
              sx={{
                p: 0,
                width: 68,
                minWidth: 64,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "4px",
                textTransform: "none",
                bgcolor: "transparent",
                "&:hover, &:active, &:focus-visible": {
                  bgcolor: "transparent",
                },
                "&:hover": {
                  "& .quick-action-circle": {
                    transform: "translateY(-2px)",
                    borderColor: action.active ? brand.color.primary : alpha(brand.color.primary, 0.35),
                    bgcolor: action.active ? brand.color.primary : alpha(brand.color.primary, 0.08),
                    boxShadow: action.active
                      ? `0 8px 18px ${alpha(brand.color.primary, 0.32)}`
                      : `0 6px 16px ${alpha(brand.color.primary, 0.14)}`,
                  },
                  "& .quick-action-label": {
                    color: brand.color.primary,
                  },
                },
                "&:active .quick-action-circle": {
                  transform: "scale(0.96)",
                  bgcolor: action.active ? brand.color.primary : alpha(brand.color.primary, 0.14),
                },
                "&:focus-visible .quick-action-circle": {
                  outline: `2px solid ${brand.color.primary}`,
                  outlineOffset: 2,
                },
              }}
              type="button"
              variant="text"
            >
              <Box
                className="quick-action-circle"
                sx={{
                  width: 64,
                  height: 64,
                  borderRadius: "32px",
                  display: "grid",
                  placeItems: "center",
                  bgcolor: action.active ? brand.color.primary : "common.white",
                  color: action.active ? "common.white" : brand.color.primary,
                  border: "1px solid",
                  borderColor: action.active ? brand.color.primary : "#E2E5F2",
                  boxShadow: action.active
                    ? `0 6px 16px ${alpha(brand.color.primary, 0.26)}`
                    : "0 1px 3px rgba(11, 17, 65, 0.04)",
                  transition: "transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease, background-color 160ms ease",
                }}
              >
                {action.icon}
              </Box>
              <Typography
                className="quick-action-label"
                component="span"
                sx={{
                  fontSize: "11px",
                  fontWeight: action.active ? 600 : 500,
                  color: action.active ? brand.color.primary : "#64748B",
                  lineHeight: 1.25,
                  letterSpacing: "-0.06px",
                  textAlign: "center",
                  whiteSpace: "nowrap",
                  transition: "color 160ms ease",
                }}
              >
                {action.label}
              </Typography>
            </Button>
          ))}
        </Box>

        {recipientMode === "directory" && selectedContact ? (
          /* Pantalla 02: Contacto seleccionado */
          <Stack spacing="10px">
            <Box
              sx={{
                px: "18px",
                py: "16px",
                borderRadius: "20.6px",
                bgcolor: "common.white",
                border: `1.5px solid ${brand.color.primary}`,
              }}
            >
              <Stack
                direction="row"
                sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: "10px" }}
              >
                <Box
                  sx={{
                    px: "10px",
                    py: "4px",
                    borderRadius: "10px",
                    bgcolor: alpha(brand.color.primary, 0.1),
                    color: brand.color.primary,
                    fontSize: "11px",
                    fontWeight: 700,
                    letterSpacing: "-0.06px",
                  }}
                >
                  Contacto seleccionado
                </Box>
                <Button
                  disabled={isSubmitting}
                  onClick={onChangeRecipient}
                  size="small"
                  sx={{
                    minWidth: 0,
                    px: 1,
                    py: 0.25,
                    borderRadius: "8px",
                    fontSize: "12px",
                    fontWeight: 600,
                    textTransform: "none",
                    color: brand.color.primary,
                    "&:hover": {
                      bgcolor: alpha(brand.color.primary, 0.08),
                    },
                  }}
                  type="button"
                  variant="text"
                >
                  Cambiar
                </Button>
              </Stack>

              <Typography
                sx={{
                  color: "#0B1141",
                  fontSize: "17px",
                  fontWeight: 700,
                  letterSpacing: "-0.1px",
                  mb: "6px",
                }}
              >
                {selectedContact.name}
              </Typography>

              <Box>
                <SummaryRow label="Teléfono" value={formatPhoneDigitsInput(selectedContact.phone)} />
                <SummaryRow
                  label="Documento"
                  value={formatDocument(selectedContact.documentType, selectedContact.documentNumber)}
                />
                <SummaryRow
                  label="Banco destino"
                  value={selectedContactBank
                    ? `${selectedContactBank.code} · ${selectedContactBank.name}`
                    : selectedContact.bankCode}
                />
              </Box>
            </Box>

            {/* Tarjeta resumen de monto + plan estimado (Figma 2407:9539) */}
            <Box
              sx={{
                px: "16px",
                py: "12px",
                borderRadius: "20.6px",
                bgcolor: "common.white",
                border: "1px solid #E2E5F2",
              }}
            >
              <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                <Typography sx={{ color: "#64748B", fontSize: "12px", fontWeight: 500 }}>
                  Monto a enviar (Bs.)
                </Typography>
                <Typography sx={{ color: "#0B1141", fontSize: "22px", fontWeight: 700, letterSpacing: "-0.13px" }}>
                  Bs. {amount ? formatAmountOnBlur(amount) : "0,00"}
                </Typography>
              </Stack>
              <Typography sx={{ mt: "6px", color: estimatedPlanColor, fontSize: "11px", fontWeight: 600 }}>
                {estimatedPlanText}
              </Typography>
            </Box>
          </Stack>
        ) : recipientMode === "self" ? (
          /* Pantalla 03: Pago a mi cuenta */
          <Stack spacing="10px">
            <Box
              sx={{
                px: "18px",
                py: "16px",
                borderRadius: "20.6px",
                bgcolor: "common.white",
                border: "1.5px solid #12B76A",
              }}
            >
              <Stack
                direction="row"
                sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: "10px" }}
              >
                <Box
                  sx={{
                    px: "10px",
                    py: "4px",
                    borderRadius: "10px",
                    bgcolor: "#E9FCF2",
                    color: "#067647",
                    fontSize: "11px",
                    fontWeight: 700,
                    letterSpacing: "-0.06px",
                  }}
                >
                  Titular verificado · 1 tap
                </Box>
                <Button
                  disabled={isSubmitting}
                  onClick={() => setIsEditingSelfBank((current) => !current)}
                  size="small"
                  sx={{
                    minWidth: 0,
                    px: 1,
                    py: 0.25,
                    borderRadius: "8px",
                    fontSize: "12px",
                    fontWeight: 600,
                    textTransform: "none",
                    color: brand.color.primary,
                    "&:hover": {
                      bgcolor: alpha(brand.color.primary, 0.08),
                    },
                  }}
                  type="button"
                  variant="text"
                >
                  {isEditingSelfBank ? "Cerrar bancos" : "Cambiar banco"}
                </Button>
              </Stack>

              <Typography
                sx={{
                  color: "#0B1141",
                  fontSize: "17px",
                  fontWeight: 700,
                  letterSpacing: "-0.1px",
                  mb: "6px",
                }}
              >
                {selfDisplayName ? `${selfDisplayName} (Mi cuenta)` : "Mi cuenta"}
              </Typography>

              <Box>
                <SummaryRow
                  label="Mi teléfono"
                  value={manualRecipient.phone ? formatPhoneDigitsInput(manualRecipient.phone) : "Pendiente"}
                />
                <SummaryRow
                  label="Mi cédula"
                  value={manualRecipient.documentNumber
                    ? formatDocument(manualRecipient.documentType, manualRecipient.documentNumber)
                    : "Pendiente"}
                />
                <SummaryRow
                  label="Mi banco destino"
                  value={recipientBank
                    ? `${recipientBank.code} · ${recipientBank.name}`
                    : "Selecciona un banco"}
                />
              </Box>

              {(errors.phone || errors.documentNumber) ? (
                <Typography
                  role="alert"
                  sx={{
                    mt: "10px",
                    color: "#D92D20",
                    fontSize: "12px",
                    fontWeight: 500,
                    lineHeight: 1.4,
                  }}
                >
                  {errors.phone ?? errors.documentNumber}
                </Typography>
              ) : null}
            </Box>

            {(!manualRecipient.bankCode || isEditingSelfBank) && bankSelectField}

            {/* Tarjeta resumen Monto a recibir (Bs.) (Figma 2407:9614) */}
            <Box
              sx={{
                px: "16px",
                py: "12px",
                borderRadius: "20.6px",
                bgcolor: "common.white",
                border: "1px solid #E2E5F2",
              }}
            >
              <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                <Typography sx={{ color: "#64748B", fontSize: "12px", fontWeight: 500 }}>
                  Monto a recibir (Bs.)
                </Typography>
                <Typography sx={{ color: "#0B1141", fontSize: "22px", fontWeight: 700, letterSpacing: "-0.13px" }}>
                  Bs. {amount ? formatAmountOnBlur(amount) : "0,00"}
                </Typography>
              </Stack>
              <Typography sx={{ mt: "6px", color: estimatedPlanColor, fontSize: "11px", fontWeight: 600 }}>
                {estimatedPlanText}
              </Typography>
            </Box>
          </Stack>
        ) : (
          /* Pantalla 01: Formulario directo */
          <Stack spacing="10px">
            {bankSelectField}

            {/* Documento de identidad — fila horizontal: [V v] | [Documento de identidad / Ej. 12.345.678] */}
            <Box>
              <Box
                sx={{
                  ...interactiveFieldSx(Boolean(errors.documentNumber), brand.color.primary),
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "flex-start",
                  pl: "14px",
                  pr: "16px",
                  gap: "12px",
                }}
              >
                <Select
                  IconComponent={KeyboardArrowDownRounded}
                  aria-label="Tipo de documento"
                  disabled={isSubmitting}
                  onChange={(event) => onManualChange("documentType", event.target.value as DocumentType)}
                  sx={{
                    height: 32,
                    borderRadius: "12px",
                    bgcolor: alpha(brand.color.primary, 0.1),
                    color: brand.color.primary,
                    fontSize: "14px",
                    fontWeight: 700,
                    flexShrink: 0,
                    transition: "background-color 150ms ease",
                    "&:hover": {
                      bgcolor: alpha(brand.color.primary, 0.17),
                    },
                    "& .MuiSelect-select": {
                      py: "6px",
                      pl: "10px",
                      pr: "24px !important",
                      lineHeight: 1.2,
                    },
                    "& .MuiSelect-icon": {
                      color: brand.color.primary,
                      fontSize: 16,
                      right: 5,
                    },
                    "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                  }}
                  value={manualRecipient.documentType}
                  variant="outlined"
                >
                  <MenuItem value="V">V</MenuItem>
                  <MenuItem value="J">J</MenuItem>
                </Select>

                <Box aria-hidden="true" sx={{ width: "1px", height: 28, bgcolor: "#DADEE9", flexShrink: 0 }} />

                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    component="label"
                    htmlFor="mobile-payment-document"
                    sx={{ display: "block", color: "#4B5563", fontSize: "12px", fontWeight: 500, lineHeight: 1.2 }}
                  >
                    Documento de identidad
                  </Typography>
                  <InputBase
                    disabled={isSubmitting}
                    fullWidth
                    id="mobile-payment-document"
                    inputProps={{ inputMode: "numeric", maxLength: 11 }}
                    inputRef={documentRef}
                    name="documentNumber"
                    onChange={(event) =>
                      onManualChange("documentNumber", event.target.value.replace(/\D/g, "").slice(0, 9))
                    }
                    placeholder="Ej. 12.345.678"
                    sx={{
                      mt: "2px",
                      color: "#111827",
                      fontSize: "16px",
                      fontWeight: 600,
                      "& input": { p: 0, lineHeight: 1.3 },
                      "& input::placeholder": {
                        color: "#7C8696",
                        fontWeight: 400,
                        opacity: 1,
                      },
                    }}
                    value={formatDocumentDigitsInput(manualRecipient.documentNumber)}
                  />
                </Box>
              </Box>
              {errors.documentNumber && (
                <Typography color="error" role="alert" sx={{ display: "block", mt: 0.5, px: 1 }} variant="caption">
                  {errors.documentNumber}
                </Typography>
              )}
            </Box>

            {/* Teléfono del beneficiario */}
            <Box>
              <Box sx={interactiveFieldSx(Boolean(errors.phone), brand.color.primary)}>
                <Typography
                  component="label"
                  htmlFor="mobile-payment-phone"
                  sx={{ color: "#555B66", fontSize: "12px", fontWeight: 500, lineHeight: 1.2 }}
                >
                  Teléfono del beneficiario
                </Typography>
                <InputBase
                  disabled={isSubmitting}
                  fullWidth
                  id="mobile-payment-phone"
                  inputProps={{ inputMode: "tel", maxLength: 13 }}
                  inputRef={phoneRef}
                  name="phone"
                  onChange={(event) =>
                    onManualChange("phone", event.target.value.replace(/\D/g, "").slice(0, 11))
                  }
                  placeholder="Ej. 0414-000-0000"
                  sx={{
                    mt: "2px",
                    color: "#111827",
                    fontSize: "16px",
                    fontWeight: 600,
                    "& input": { p: 0, lineHeight: 1.3 },
                    "& input::placeholder": {
                      color: "#7C8696",
                      fontWeight: 400,
                      opacity: 1,
                    },
                  }}
                  value={formatPhoneDigitsInput(manualRecipient.phone)}
                />
              </Box>
              {errors.phone && (
                <Typography color="error" role="alert" sx={{ display: "block", mt: 0.5, px: 1 }} variant="caption">
                  {errors.phone}
                </Typography>
              )}
            </Box>

            {/* Guardar contacto (Figma 2407:9466: título + subtítulo) */}
            <Box
              component="label"
              sx={{
                height: 62,
                px: "14px",
                py: "10px",
                borderRadius: "16px",
                bgcolor: "common.white",
                border: "1px solid",
                borderColor: manualRecipient.saveToDirectory
                  ? alpha(brand.color.primary, 0.45)
                  : "#E2E5F2",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                cursor: isSubmitting ? "default" : "pointer",
                userSelect: "none",
                transition: "border-color 160ms ease, background-color 160ms ease",
                "&:hover": {
                  borderColor: isSubmitting ? "#E2E5F2" : "#B8C1DC",
                  bgcolor: isSubmitting ? "common.white" : "#FCFCFF",
                },
              }}
            >
              <Checkbox
                checked={manualRecipient.saveToDirectory}
                disabled={isSubmitting}
                onChange={(event) => onManualChange("saveToDirectory", event.target.checked)}
                size="small"
                sx={{
                  p: 0.25,
                  color: "#CBD2E9",
                  "&.Mui-checked": { color: brand.color.primary },
                }}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ color: "#0B1141", fontSize: "13px", fontWeight: 600, lineHeight: 1.25 }}>
                  Guardar contacto
                </Typography>
                <Typography sx={{ color: "#64748B", fontSize: "11px", fontWeight: 400, lineHeight: 1.3 }}>
                  Guárdalo para agilizar tus próximos pagos
                </Typography>
              </Box>
            </Box>

            {manualRecipient.saveToDirectory && (
              <Box>
                <Box sx={interactiveFieldSx(Boolean(errors.name), brand.color.primary)}>
                  <Typography
                    component="label"
                    htmlFor="mobile-payment-name"
                    sx={{ color: "#555B66", fontSize: "12px", fontWeight: 500, lineHeight: 1.2 }}
                  >
                    Nombre del contacto
                  </Typography>
                  <InputBase
                    disabled={isSubmitting}
                    fullWidth
                    id="mobile-payment-name"
                    inputProps={{ maxLength: 60 }}
                    inputRef={nameRef}
                    name="name"
                    onChange={(event) => onManualChange("name", event.target.value)}
                    placeholder="Ej. María González"
                    sx={{
                      mt: "2px",
                      color: "#111827",
                      fontSize: "16px",
                      fontWeight: 600,
                      "& input": { p: 0, lineHeight: 1.3 },
                      "& input::placeholder": {
                        color: "#7C8696",
                        fontWeight: 400,
                        opacity: 1,
                      },
                    }}
                    value={manualRecipient.name}
                  />
                </Box>
                {errors.name && (
                  <Typography color="error" role="alert" sx={{ display: "block", mt: 0.5, px: 1 }} variant="caption">
                    {errors.name}
                  </Typography>
                )}
              </Box>
            )}
          </Stack>
        )}

        {/* Concepto (opcional) + Categoría del movimiento (íconos preservados) */}
        <Stack spacing="10px" sx={{ mt: "10px !important" }}>
          <Box
            sx={interactiveFieldSx(
              false,
              brand.color.primary,
              isSelectedCardMode ? "20.6px" : "16px",
            )}
          >
            <Typography
              component="label"
              htmlFor="mobile-payment-concept"
              sx={{
                color: isSelectedCardMode ? "#64748B" : "#555B66",
                fontSize: isSelectedCardMode ? "11px" : "12px",
                fontWeight: 500,
                lineHeight: 1.2,
              }}
            >
              Concepto (opcional)
            </Typography>
            <InputBase
              disabled={isSubmitting}
              fullWidth
              id="mobile-payment-concept"
              inputProps={{ maxLength: maxPaymentConceptLength }}
              name="concept"
              onChange={(event) => onConceptChange(event.target.value)}
              placeholder="Ej. Pago de servicios"
              sx={{
                mt: "2px",
                color: "#111827",
                fontSize: isSelectedCardMode ? "14px" : "16px",
                fontWeight: 600,
                "& input": { p: 0, lineHeight: 1.3 },
                "& input::placeholder": {
                  color: "#7C8696",
                  fontWeight: 400,
                  opacity: 1,
                },
              }}
              value={concept}
            />
          </Box>

          <Box>
            <Typography
              sx={{ color: "#555B66", fontSize: "12px", fontWeight: 600, mb: 0.75, px: 0.5 }}
            >
              Categoría del movimiento (opcional)
            </Typography>
            <PaymentIconSelector
              disabled={isSubmitting}
              onSelect={onSelectIcon}
              selectedIcon={selectedIcon}
            />
          </Box>
        </Stack>

        {errors.recipient && (
          <Typography color="error" role="alert" sx={{ px: 1 }} variant="caption">
            {errors.recipient}
          </Typography>
        )}

        {submitError && (
          <Alert aria-live="assertive" role="alert" severity="error" sx={{ borderRadius: "16px" }}>
            {submitError}
          </Alert>
        )}

        <Box sx={{ mt: "auto", pt: 0.5 }}>
          <Button
            disabled={!canSubmit}
            fullWidth
            sx={{
              height: 59,
              minHeight: 59,
              borderRadius: "40px",
              fontSize: "18px",
              fontWeight: 700,
              letterSpacing: "-0.35px",
              textTransform: "none",
              bgcolor: brand.color.primary,
              color: "common.white",
              border: "0.75px solid rgba(255, 255, 255, 0.35)",
              boxShadow: `0px 1px 2px 0px ${alpha(brand.color.primary, 0.24)}, 0px 0px 0px 1px ${brand.color.primary}`,
              transition: "transform 150ms ease, box-shadow 150ms ease, background-color 150ms ease",
              "&:hover": {
                bgcolor: brand.color.primary,
                filter: "brightness(0.95)",
                transform: "translateY(-1px)",
                boxShadow: `0px 8px 20px ${alpha(brand.color.primary, 0.3)}`,
              },
              "&:active": {
                transform: "translateY(0)",
              },
              "&.Mui-disabled": {
                bgcolor: "#B0BAD4",
                border: "0.75px solid #C8D0E4",
                color: "#38465F",
                boxShadow: "none",
              },
            }}
            type="submit"
            variant="contained"
          >
            {isSubmitting
              ? "Preparando pago…"
              : isSelectedCardMode
                ? "Revisar y continuar"
                : "Continuar"}
          </Button>
        </Box>
      </Stack>
    </Box>
  );
}
