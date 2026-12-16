"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import {
  CheckCircleRounded,
  ContactsRounded,
  ContentPasteRounded,
  KeyboardArrowDownRounded,
  PersonRounded,
  QrCodeScannerRounded,
  VisibilityOffRounded,
  VisibilityRounded,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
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
  formatDocument,
  formatPhone,
  getBank,
  parseAmountToMinorUnits,
} from "../format";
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
import { MobilePaymentGuide } from "./MobilePaymentGuide";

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
  manualRecipient: ManualRecipientData;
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
  onOpenQr: () => void;
  onPasteData: () => void;
  onSelectSelf: () => void;
  onSelectIcon: (icon: PaymentIconId | null) => void;
}>;

const fieldBoxSx = (hasError: boolean) => ({
  minHeight: 62,
  px: 2,
  py: 1,
  borderRadius: "16px",
  bgcolor: "common.white",
  border: "1.5px solid",
  borderColor: hasError ? "error.main" : "#E2E5F2",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  transition: "border-color 150ms ease",
  "&:focus-within": {
    borderColor: hasError ? "error.main" : "primary.main",
  },
});

function SummaryRow({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <Stack
      direction="row"
      sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 1.5 }}
    >
      <Typography sx={{ color: "#64748B", fontSize: "0.75rem", fontWeight: 500, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        sx={{
          color: "#0B1141",
          fontSize: "0.8125rem",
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
  manualRecipient,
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
  onOpenQr,
  onPasteData,
  onSelectSelf,
  onSelectIcon,
}: RecipientDetailsStepProps) {
  const { brand } = useBrandTheme();
  const [hideBalance, setHideBalance] = useState(false);
  const [isEditingSelfBank, setIsEditingSelfBank] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const bankRef = useRef<HTMLDivElement>(null);
  const documentRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const accessCopy = accessStatus === "active"
    ? { label: "Disponible", indicatorColor: "#32D74B" }
    : accessStatus === "suspended"
      ? { label: "Suspendido", indicatorColor: "#FFD60A" }
      : { label: "Bloqueado", indicatorColor: "#FF453A" };
  const restrictionMessage = getMobilePaymentRestrictionMessage(accessStatus);
  const recipientBank = getBank(banks, manualRecipient.bankCode);
  const selectedContactBank = selectedContact ? getBank(banks, selectedContact.bankCode) : undefined;
  const isSelectedCardMode = (recipientMode === "directory" && selectedContact !== null)
    || recipientMode === "self";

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
    const wasAtEnd = selectionStart === rawValue.length;
    const distanceFromEnd = rawValue.length - selectionStart;
    const formattedValue = formatAmountInput(rawValue);
    onAmountChange(formattedValue, parseAmountToMinorUnits(formattedValue));

    window.requestAnimationFrame(() => {
      const nextCaretPosition = wasAtEnd
        ? formattedValue.length
        : Math.max(0, formattedValue.length - distanceFromEnd);
      input.setSelectionRange(nextCaretPosition, nextCaretPosition);
    });
  };

  const completeAmountFormat = () => {
    const formattedValue = formatAmountOnBlur(amount);
    onAmountChange(formattedValue, parseAmountToMinorUnits(formattedValue));
  };

  const quickActions = [
    {
      id: "self",
      label: "A mi cuenta",
      active: recipientMode === "self",
      disabled: isSubmitting || isLoadingSelfProfile,
      icon: <PersonRounded sx={{ fontSize: 26 }} />,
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
      icon: <ContactsRounded sx={{ fontSize: 24 }} />,
      onClick: onOpenDirectory,
    },
    {
      id: "qr",
      label: "Escanear QR",
      active: false,
      disabled: isSubmitting,
      icon: <QrCodeScannerRounded sx={{ fontSize: 24 }} />,
      onClick: onOpenQr,
    },
    {
      id: "paste",
      label: "Pegar datos",
      active: false,
      disabled: isSubmitting,
      icon: <ContentPasteRounded sx={{ fontSize: 24 }} />,
      onClick: onPasteData,
    },
  ];

  const amountField = (
    <Box>
      <Box
        sx={{
          minHeight: 62,
          px: 2,
          py: 1,
          borderRadius: "20.6px",
          bgcolor: "common.white",
          border: "1.5px solid",
          borderColor: errors.amount ? "error.main" : "#DADEE9",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          transition: "border-color 150ms ease",
          "&:focus-within": {
            borderColor: errors.amount ? "error.main" : "primary.main",
          },
        }}
      >
        <Typography
          component="label"
          htmlFor="mobile-payment-amount"
          sx={{ color: "#4B5563", fontSize: "0.75rem", fontWeight: 500, lineHeight: 1.2 }}
        >
          Monto a enviar (Bs.)
        </Typography>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mt: 0.25 }}>
          <Typography
            component="span"
            sx={{ color: "#111827", fontSize: "1.0625rem", fontWeight: 700, flexShrink: 0 }}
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
            placeholder="0,00"
            sx={{
              color: "#111827",
              fontSize: "1.125rem",
              fontWeight: 700,
              "& input": { p: 0 },
              "& input::placeholder": { color: "#9CA3AF", opacity: 1 },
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
  );

  const bankSelectField = (
    <Box ref={bankRef}>
      <Box sx={fieldBoxSx(Boolean(errors.bankCode))}>
        <Typography
          component="label"
          htmlFor="mobile-payment-bank"
          sx={{ color: "#4B5563", fontSize: "0.75rem", fontWeight: 500, lineHeight: 1.2 }}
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
                <Typography component="span" sx={{ color: "#9CA3AF", fontSize: "0.9375rem", fontWeight: 500 }}>
                  Selecciona el banco
                </Typography>
              );
            }
            const bank = getBank(banks, String(selected));
            return bank ? `${bank.code} · ${bank.name}` : String(selected);
          }}
          sx={{
            mt: 0.25,
            color: "#111827",
            fontSize: "0.9375rem",
            fontWeight: 600,
            "& .MuiSelect-select": { p: 0, pr: "24px !important" },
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
      sx={{ flex: 1, display: "flex", flexDirection: "column", pb: 2.5 }}
    >
      <Stack spacing={2.25} sx={{ flex: 1 }}>
        <PrimaryFinancialCard labelledBy="mobile-payment-available-title">
          <Stack spacing={0.25} sx={{ alignItems: "flex-start", textAlign: "left" }}>
            <Stack
              direction="row"
              sx={{ width: "100%", alignItems: "center", justifyContent: "space-between", gap: 1 }}
            >
              <Typography
                id="mobile-payment-available-title"
                sx={{ display: "flex", alignItems: "center", gap: 0.75, fontSize: "0.875rem", fontWeight: 700 }}
              >
                {accessCopy.label}
                <Box
                  aria-hidden="true"
                  component="span"
                  sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: accessCopy.indicatorColor }}
                />
              </Typography>
              <Stack direction="row" sx={{ alignItems: "center", gap: 0.5 }}>
                {isPreview && (
                  <Typography sx={{ color: "#FFD4AA", fontSize: 11, fontWeight: 600 }}>
                    Vista previa
                  </Typography>
                )}
                <IconButton
                  aria-label={hideBalance ? "Mostrar saldo disponible" : "Ocultar saldo disponible"}
                  onClick={() => setHideBalance((current) => !current)}
                  size="small"
                  sx={{ color: "common.white", p: 0.5 }}
                  type="button"
                >
                  {hideBalance ? <VisibilityOffRounded fontSize="small" /> : <VisibilityRounded fontSize="small" />}
                </IconButton>
                <MobilePaymentGuide autoOpen={accessStatus === "active"} disabled={isSubmitting} isTcp={isTcp} />
              </Stack>
            </Stack>
            <Typography
              sx={{
                fontSize: "clamp(1.625rem, 7.5vw, 2.25rem)",
                fontWeight: 800,
                letterSpacing: "-0.03em",
                lineHeight: 1.15,
                overflowWrap: "anywhere",
              }}
            >
              {hideBalance ? "Bs. ••••••" : availableLabel}
            </Typography>
          </Stack>
        </PrimaryFinancialCard>

        {restrictionMessage && (
          <Alert aria-live="assertive" role="alert" severity={accessStatus === "blocked" ? "error" : "warning"}>
            {restrictionMessage}
          </Alert>
        )}

        {!isSelectedCardMode && amountField}

        <Box
          aria-label="Accesos rápidos de Pago Móvil"
          role="group"
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: 1,
          }}
        >
          {quickActions.map((action) => (
            <Button
              aria-pressed={action.active}
              disabled={action.disabled}
              key={action.id}
              onClick={action.onClick}
              sx={{
                p: 0,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 0.75,
                textTransform: "none",
                "&:hover": { bgcolor: "transparent" },
              }}
              type="button"
              variant="text"
            >
              <Box
                sx={{
                  width: 60,
                  height: 60,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  bgcolor: action.active ? brand.color.primary : "common.white",
                  color: action.active ? "common.white" : brand.color.primary,
                  border: "1.5px solid",
                  borderColor: action.active ? brand.color.primary : "#E2E5F2",
                  boxShadow: action.active
                    ? `0 6px 16px ${alpha(brand.color.primary, 0.28)}`
                    : "0 2px 8px rgba(11, 17, 65, 0.05)",
                  transition: "all 150ms ease",
                }}
              >
                {action.icon}
              </Box>
              <Typography
                component="span"
                sx={{
                  fontSize: "0.6875rem",
                  fontWeight: action.active ? 700 : 500,
                  color: action.active ? brand.color.primary : "#64748B",
                  lineHeight: 1.2,
                  textAlign: "center",
                }}
              >
                {action.label}
              </Typography>
            </Button>
          ))}
        </Box>

        {recipientMode === "directory" && selectedContact ? (
          <Stack spacing={1.5}>
            <Box
              sx={{
                p: 2,
                borderRadius: "20.6px",
                bgcolor: "common.white",
                border: `1.5px solid ${brand.color.primary}`,
                boxShadow: "0 4px 16px rgba(11, 17, 65, 0.06)",
              }}
            >
              <Stack
                direction="row"
                sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1 }}
              >
                <Box
                  sx={{
                    px: 1.25,
                    py: 0.35,
                    borderRadius: "999px",
                    bgcolor: alpha(brand.color.primary, 0.1),
                    color: brand.color.primary,
                    fontSize: "0.6875rem",
                    fontWeight: 700,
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
                    p: 0,
                    fontSize: "0.8125rem",
                    fontWeight: 700,
                    textTransform: "none",
                    color: brand.color.primary,
                  }}
                  type="button"
                  variant="text"
                >
                  Cambiar
                </Button>
              </Stack>

              <Typography sx={{ color: "#0B1141", fontSize: "1.0625rem", fontWeight: 700, mb: 1.25 }}>
                {selectedContact.name}
              </Typography>

              <Stack spacing={0.75}>
                <SummaryRow label="Teléfono" value={formatPhone(selectedContact.phone)} />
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
              </Stack>
            </Box>

            {amountField}
          </Stack>
        ) : recipientMode === "self" ? (
          <Stack spacing={1.5}>
            <Box
              sx={{
                p: 2,
                borderRadius: "20.6px",
                bgcolor: "common.white",
                border: "1.5px solid #12B76A",
                boxShadow: "0 4px 16px rgba(18, 183, 106, 0.08)",
              }}
            >
              <Stack
                direction="row"
                sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1 }}
              >
                <Stack
                  direction="row"
                  spacing={0.5}
                  sx={{
                    alignItems: "center",
                    px: 1.25,
                    py: 0.35,
                    borderRadius: "999px",
                    bgcolor: "#E9FCF2",
                    color: "#067647",
                    fontSize: "0.6875rem",
                    fontWeight: 700,
                  }}
                >
                  <CheckCircleRounded sx={{ fontSize: 14 }} />
                  <span>Titular verificado · 1 tap</span>
                </Stack>
                <Button
                  disabled={isSubmitting}
                  onClick={() => setIsEditingSelfBank((current) => !current)}
                  size="small"
                  sx={{
                    minWidth: 0,
                    p: 0,
                    fontSize: "0.8125rem",
                    fontWeight: 700,
                    textTransform: "none",
                    color: "#067647",
                  }}
                  type="button"
                  variant="text"
                >
                  {isEditingSelfBank ? "Listo" : "Cambiar banco"}
                </Button>
              </Stack>

              <Typography sx={{ color: "#0B1141", fontSize: "1.0625rem", fontWeight: 700, mb: 1.25 }}>
                {selfDisplayName ? `${selfDisplayName} (Mi cuenta)` : "Mi cuenta"}
              </Typography>

              <Stack spacing={0.75}>
                <SummaryRow
                  label="Mi teléfono"
                  value={manualRecipient.phone ? formatPhone(manualRecipient.phone) : "Pendiente"}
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
                    : "Selecciona tu banco"}
                />
              </Stack>
            </Box>

            {(!manualRecipient.bankCode || isEditingSelfBank) && bankSelectField}
            {amountField}
          </Stack>
        ) : (
          <Stack spacing={1.25}>
            {bankSelectField}

            <Box>
              <Box sx={fieldBoxSx(Boolean(errors.documentNumber))}>
                <Typography
                  component="label"
                  htmlFor="mobile-payment-document"
                  sx={{ color: "#4B5563", fontSize: "0.75rem", fontWeight: 500, lineHeight: 1.2 }}
                >
                  Documento de identidad
                </Typography>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mt: 0.35 }}>
                  <Select
                    aria-label="Tipo de documento"
                    disabled={isSubmitting}
                    onChange={(event) => onManualChange("documentType", event.target.value as DocumentType)}
                    sx={{
                      minWidth: 58,
                      height: 30,
                      borderRadius: "10px",
                      bgcolor: alpha(brand.color.primary, 0.1),
                      color: brand.color.primary,
                      fontSize: "0.875rem",
                      fontWeight: 700,
                      "& .MuiSelect-select": {
                        py: 0.25,
                        pl: 1.25,
                        pr: "24px !important",
                      },
                      "& .MuiSelect-icon": {
                        color: brand.color.primary,
                        right: 4,
                      },
                      "& .MuiOutlinedInput-notchedOutline": { border: "none" },
                    }}
                    value={manualRecipient.documentType}
                    variant="outlined"
                  >
                    <MenuItem value="V">V</MenuItem>
                    <MenuItem value="J">J</MenuItem>
                  </Select>
                  <Box aria-hidden="true" sx={{ width: "1px", height: 24, bgcolor: "#DADEE9", flexShrink: 0 }} />
                  <InputBase
                    disabled={isSubmitting}
                    fullWidth
                    id="mobile-payment-document"
                    inputProps={{ inputMode: "numeric", maxLength: 9 }}
                    inputRef={documentRef}
                    name="documentNumber"
                    onChange={(event) =>
                      onManualChange("documentNumber", event.target.value.replace(/\D/g, "").slice(0, 9))
                    }
                    placeholder="Ej. 12345678"
                    sx={{
                      color: "#111827",
                      fontSize: "1rem",
                      fontWeight: 600,
                      "& input": { p: 0 },
                      "& input::placeholder": { color: "#9CA3AF", opacity: 1 },
                    }}
                    value={manualRecipient.documentNumber}
                  />
                </Stack>
              </Box>
              {errors.documentNumber && (
                <Typography color="error" role="alert" sx={{ display: "block", mt: 0.5, px: 1 }} variant="caption">
                  {errors.documentNumber}
                </Typography>
              )}
            </Box>

            <Box>
              <Box sx={fieldBoxSx(Boolean(errors.phone))}>
                <Typography
                  component="label"
                  htmlFor="mobile-payment-phone"
                  sx={{ color: "#4B5563", fontSize: "0.75rem", fontWeight: 500, lineHeight: 1.2 }}
                >
                  Teléfono del beneficiario
                </Typography>
                <InputBase
                  disabled={isSubmitting}
                  fullWidth
                  id="mobile-payment-phone"
                  inputProps={{ inputMode: "tel", maxLength: 11 }}
                  inputRef={phoneRef}
                  name="phone"
                  onChange={(event) =>
                    onManualChange("phone", event.target.value.replace(/\D/g, "").slice(0, 11))
                  }
                  placeholder="0414-0000000"
                  sx={{
                    mt: 0.25,
                    color: "#111827",
                    fontSize: "1rem",
                    fontWeight: 600,
                    "& input": { p: 0 },
                    "& input::placeholder": { color: "#9CA3AF", opacity: 1 },
                  }}
                  value={manualRecipient.phone}
                />
              </Box>
              {errors.phone && (
                <Typography color="error" role="alert" sx={{ display: "block", mt: 0.5, px: 1 }} variant="caption">
                  {errors.phone}
                </Typography>
              )}
            </Box>

            <Box
              sx={{
                px: 1.5,
                py: 0.75,
                borderRadius: "16px",
                bgcolor: "common.white",
                border: "1.5px solid #E2E5F2",
              }}
            >
              <FormControlLabel
                control={(
                  <Checkbox
                    checked={manualRecipient.saveToDirectory}
                    disabled={isSubmitting}
                    onChange={(event) => onManualChange("saveToDirectory", event.target.checked)}
                    size="small"
                  />
                )}
                label={(
                  <Typography sx={{ color: "#0B1141", fontSize: "0.875rem", fontWeight: 600 }}>
                    Guardar contacto en mi directorio
                  </Typography>
                )}
                sx={{ m: 0, width: "100%" }}
              />
            </Box>

            {manualRecipient.saveToDirectory && (
              <Box>
                <Box sx={fieldBoxSx(Boolean(errors.name))}>
                  <Typography
                    component="label"
                    htmlFor="mobile-payment-name"
                    sx={{ color: "#4B5563", fontSize: "0.75rem", fontWeight: 500, lineHeight: 1.2 }}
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
                      mt: 0.25,
                      color: "#111827",
                      fontSize: "1rem",
                      fontWeight: 600,
                      "& input": { p: 0 },
                      "& input::placeholder": { color: "#9CA3AF", opacity: 1 },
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

        <Stack spacing={1.25}>
          <Box sx={fieldBoxSx(false)}>
            <Typography
              component="label"
              htmlFor="mobile-payment-concept"
              sx={{ color: "#4B5563", fontSize: "0.75rem", fontWeight: 500, lineHeight: 1.2 }}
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
              placeholder="Ej. Almuerzo, farmacia, mercado..."
              sx={{
                mt: 0.25,
                color: "#111827",
                fontSize: "0.9375rem",
                fontWeight: 500,
                "& input": { p: 0 },
                "& input::placeholder": { color: "#9CA3AF", opacity: 1 },
              }}
              value={concept}
            />
          </Box>

          <Box>
            <Typography
              sx={{ color: "#4B5563", fontSize: "0.75rem", fontWeight: 600, mb: 0.75, px: 0.5 }}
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

        <Button
          disabled={isSubmitting || accessStatus !== "active"}
          fullWidth
          sx={{
            mt: "auto",
            borderRadius: "40px",
            minHeight: 56,
            fontSize: "1.0625rem",
            fontWeight: 700,
            textTransform: "none",
            boxShadow: "none",
            "&.Mui-disabled": {
              bgcolor: "#B0BAD4",
              color: "#38465F",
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
      </Stack>
    </Box>
  );
}
