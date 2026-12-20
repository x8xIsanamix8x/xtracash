"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  CloudOffRounded,
  HourglassTopRounded,
  ReplayRounded,
  TaskAltRounded,
  VerifiedRounded,
  WarningAmberRounded,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";

import { pillFieldSx } from "@/features/auth/shared/pillFieldSx";
import { formatBolivars } from "@/features/home/presentation";
import { cleanPayerDocumentNumber, PAYER_DOCUMENT_TYPES, payerDocumentId } from "@/features/marketplace/paymentPresentation";
import type { PayerDocumentType } from "@/features/marketplace/paymentPresentation";
import { sessionExpiredUrl } from "@/lib/accessNotificationNavigation";
import { useBrandTheme } from "@/theme/BrandThemeProvider";

import { getCaracasCalendarDate } from "./calendarDate";
import { InstallmentsHeader } from "./components/InstallmentsHeader";
import { InstallmentsScreen, panelSlotSx, panelToBottomSx } from "./components/InstallmentsScreen";
import { ReportSuccess } from "./components/ReportResult";
import { getPillButtonSx, StateCard } from "./components/StateCard";
import { isRecord } from "./contractValidation";
import {
  bankReferencePattern,
  normalizePhoneInput,
  normalizeReferenceInput,
  reportPhoneMaxLength,
  reportPhonePattern,
} from "./reportForm";
import { getSourceBanks, InstallmentsServiceError } from "./services/installments";
import { isDebtCleared, parseTotalDebtOtpResult, parseTotalDebtPaymentResult, parseTotalDebtQuote } from "./totalDebt";
import type { TotalDebtQuote } from "./totalDebt";
import type { SourceBank } from "./types";

type Phase = "loading" | "ready" | "error" | "approved" | "partial" | "pending" | "uncertain";
type Method = "c2p" | "reporte";
type Action = "otp" | "c2p" | "reporte";
type Notice = Readonly<{ severity: "info" | "warning" | "error"; text: string }>;
type BanksState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; banks: readonly SourceBank[] }>
  | Readonly<{ status: "error" }>;

/**
 * Resultado de una llamada al BFF:
 * - `rejected`: 4xx, la operación no se hizo y se puede corregir y reintentar con otra clave.
 * - `unknown`: red, 5xx o respuesta ilegible; el cobro pudo hacerse, así que se conserva la clave.
 */
type CallOutcome =
  | Readonly<{ kind: "ok"; body: unknown }>
  | Readonly<{ kind: "unauthenticated" }>
  | Readonly<{ kind: "rejected"; error: string | null }>
  | Readonly<{ kind: "unknown" }>;

const otpPattern = /^\d{4,10}$/;
const methodOptions = [
  {
    value: "c2p",
    title: "Débito inmediato (C2P)",
    description: "Te cobramos desde tu banco con un código que recibes por SMS.",
  },
  {
    value: "reporte",
    title: "Ya hice un Pago Móvil",
    description: "Reporta el pago que hiciste a nuestra cuenta.",
  },
] as const satisfies readonly Readonly<{ value: Method; title: string; description: string }>[];
const formatUsd = (value: string) => `USD ${formatBolivars(value).replace(/^Bs\. /, "")}`;
const uncertainText = "No pudimos confirmar el resultado. Consulta el estado de tu deuda antes de repetir la operación.";

async function callTotalDebt(url: string, init?: RequestInit): Promise<CallOutcome> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store", credentials: "same-origin" });
  } catch {
    return { kind: "unknown" };
  }
  if (response.status === 401) return { kind: "unauthenticated" };

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    if (response.ok) return { kind: "unknown" };
  }
  if (response.ok) return { kind: "ok", body };
  if (response.status >= 500) return { kind: "unknown" };
  return { kind: "rejected", error: isRecord(body) && typeof body.error === "string" ? body.error : null };
}

function rejectionMessage(error: string | null): string {
  switch (error) {
    case "amount_mismatch":
      return "El monto de tu deuda cambió. Actualizamos el total; revísalo antes de volver a intentar.";
    case "no_debt":
      return "Ya no tienes deuda pendiente en esta empresa.";
    case "report_pending":
      return "Ya tienes un pago en revisión. Espera su resultado antes de intentar otro.";
    case "rate_unavailable":
      return "La tasa del día aún no está disponible. Inténtalo más tarde.";
    case "invalid_request":
      return "Revisa los datos del pago e inténtalo de nuevo.";
    default:
      return "El pago no fue aceptado. Tu deuda permanece igual; revisa los datos y vuelve a intentarlo.";
  }
}

function TotalDebtSkeleton() {
  return (
    <Stack aria-busy="true" aria-label="Consultando tu deuda total" role="status" spacing={1.5}>
      <Skeleton animation="wave" height={140} sx={{ borderRadius: 4 }} variant="rounded" />
      {[0, 1, 2, 3].map((key) => (
        <Skeleton animation="wave" height={50} key={key} sx={{ borderRadius: 99 }} variant="rounded" />
      ))}
    </Stack>
  );
}

export function TotalDebtView({ lineaId }: Readonly<{ lineaId: string }>) {
  const router = useRouter();
  const { brand } = useBrandTheme();
  const { color } = brand;
  const fieldSx = pillFieldSx(color.neutralSurface);
  const pillSx = getPillButtonSx(color.installmentsPrimary);
  const secondaryButtonSx = { minHeight: 44, borderRadius: 99, color: color.navy, fontWeight: 600 } as const;

  const [quote, setQuote] = useState<TotalDebtQuote | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [banks, setBanks] = useState<BanksState>({ status: "loading" });
  const [banksAttempt, setBanksAttempt] = useState(0);
  const [method, setMethod] = useState<Method>("c2p");
  const [senderBank, setSenderBank] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [documentType, setDocumentType] = useState<PayerDocumentType>("V");
  const [documentNumber, setDocumentNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [paymentDate, setPaymentDate] = useState(() => getCaracasCalendarDate());
  const [bankReference, setBankReference] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reportCode, setReportCode] = useState<string | null>(null);
  const [paidAmountBs, setPaidAmountBs] = useState<string | null>(null);
  const [remainingBs, setRemainingBs] = useState<string | null>(null);
  /** Clave del intento de cobro en curso y el monto con el que se creó. */
  const keyRef = useRef<{ key: string; amount: string } | null>(null);
  const pendingRef = useRef(false);
  const quoteRequestRef = useRef(0);

  const goToLogin = useCallback(() => router.replace(sessionExpiredUrl), [router]);

  const refresh = useCallback(async () => {
    const requestId = ++quoteRequestRef.current;
    setRefreshing(true);
    const query = new URLSearchParams({ lineaId, paymentDate });
    const outcome = await callTotalDebt(`/api/installments/total-payment?${query}`);
    if (requestId !== quoteRequestRef.current) return;
    setRefreshing(false);

    if (outcome.kind === "unauthenticated") { goToLogin(); return; }
    const parsed = outcome.kind === "ok" ? parseTotalDebtQuote(outcome.body) : null;
    if (!parsed) {
      setNotice({ severity: "error", text: "No pudimos consultar tu deuda total. Inténtalo de nuevo." });
      setPhase((current) => (current === "uncertain" ? current : "error"));
      return;
    }
    // Una clave solo vale para el monto con el que se creó.
    if (keyRef.current && keyRef.current.amount !== parsed.total.bs) keyRef.current = null;
    setQuote(parsed);
    setPhase((current) => (current === "loading" || current === "error" || current === "uncertain" ? "ready" : current));
  }, [goToLogin, lineaId, paymentDate]);

  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    getSourceBanks(controller.signal)
      .then((list) => { if (!controller.signal.aborted) setBanks({ status: "ready", banks: list }); })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const type = error instanceof InstallmentsServiceError ? error.type : "server";
        if (type === "aborted") return;
        if (type === "unauthenticated") { goToLogin(); return; }
        setBanks({ status: "error" });
      });
    return () => controller.abort();
  }, [banksAttempt, goToLogin]);

  function resetAttempt() {
    keyRef.current = null;
    setOtpRequested(false);
    setOtp("");
  }

  async function submit(action: Action) {
    if (!quote || busy || refreshing || pendingRef.current) return;
    pendingRef.current = true;
    setBusy(true);
    setNotice(null);

    const amount = quote.total.bs;
    // Core lo recibe sin guion, como en el contrato ("V20500000"); vacío usa la cédula del cliente.
    const payerDocument = payerDocumentId(documentType, documentNumber);
    const document = payerDocument ? { payerDocument } : {};
    const body = action === "reporte"
      ? { lineaId, amount, bankCode: senderBank, senderPhone, paymentDate, bankReference, ...document }
      : { lineaId, amount, senderBank, senderPhone, ...document, ...(action === "c2p" ? { otp } : {}) };

    if (action !== "otp" && !keyRef.current) keyRef.current = { key: crypto.randomUUID(), amount };

    try {
      const outcome = await callTotalDebt(`/api/installments/total-payment/${action}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(action === "otp" ? {} : { "Idempotency-Key": keyRef.current!.key }),
        },
        body: JSON.stringify(body),
      });

      if (outcome.kind === "unauthenticated") { goToLogin(); return; }

      if (outcome.kind === "unknown") {
        if (action === "otp") {
          setNotice({ severity: "warning", text: "No pudimos solicitar el código. Inténtalo nuevamente." });
        } else {
          // Se conserva la clave: si el usuario reintenta, Core no cobra dos veces.
          setPhase("uncertain");
          setNotice({ severity: "warning", text: uncertainText });
        }
        return;
      }

      if (outcome.kind === "rejected") {
        if (action !== "otp") keyRef.current = null;
        setNotice({ severity: "error", text: rejectionMessage(outcome.error) });
        if (outcome.error === "amount_mismatch" || outcome.error === "no_debt" || outcome.error === "report_pending") {
          resetAttempt();
          void refresh();
        }
        return;
      }

      if (action === "otp") {
        if (parseTotalDebtOtpResult(outcome.body)?.requested !== true) {
          setNotice({ severity: "warning", text: "El banco no confirmó el envío del código. Inténtalo nuevamente." });
          return;
        }
        setOtpRequested(true);
        setNotice({ severity: "info", text: "Te enviamos el código. Ingresa el OTP recibido para confirmar el cobro." });
        return;
      }

      const result = parseTotalDebtPaymentResult(outcome.body);
      if (!result) {
        setPhase("uncertain");
        setNotice({ severity: "warning", text: uncertainText });
        return;
      }
      setReportCode(result.reportCode);
      if (result.status === "RECHAZADO") {
        resetAttempt();
        setNotice({ severity: "error", text: "El pago fue rechazado. Tu deuda permanece igual; puedes intentarlo de nuevo." });
        return;
      }
      keyRef.current = null;
      setPaidAmountBs(amount);
      if (result.status === "APROBADO") {
        if (isDebtCleared(result)) {
          setPhase("approved");
        } else {
          setRemainingBs(result.deudaRestante?.bs ?? null);
          setPhase("partial");
        }
        return;
      }
      setPhase("pending");
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  }

  const installmentsHref = `/installments?lineaId=${encodeURIComponent(lineaId)}`;
  const backToInstallments = (
    <Button component={Link} href={installmentsHref} sx={pillSx} variant="contained">
      Ver mis cuotas
    </Button>
  );

  const content = (() => {
    if (phase === "loading") return <TotalDebtSkeleton />;

    if (phase === "error") {
      return (
        <StateCard
          action={(
            <Button onClick={() => void refresh()} startIcon={<ReplayRounded />} sx={pillSx} variant="contained">
              Reintentar
            </Button>
          )}
          description="Ocurrió un problema al consultar el monto total. Inténtalo nuevamente."
          icon={<CloudOffRounded />}
          title="No pudimos consultar tu deuda"
        />
      );
    }

    if (phase === "uncertain") {
      return (
        <StateCard
          action={(
            <Button
              disabled={refreshing}
              onClick={() => void refresh()}
              startIcon={refreshing ? <CircularProgress color="inherit" size={18} /> : <ReplayRounded />}
              sx={pillSx}
              variant="contained"
            >
              Consultar deuda
            </Button>
          )}
          description={notice?.text ?? uncertainText}
          icon={<WarningAmberRounded />}
          title="Estamos verificando tu pago"
        />
      );
    }

    if (phase === "approved") {
      return (
        <StateCard
          action={backToInstallments}
          description={[
            "Tu deuda total con esta empresa fue saldada.",
            paidAmountBs ? `Monto pagado: ${formatBolivars(paidAmountBs)}.` : "",
            reportCode ? `Reporte ${reportCode}.` : "",
          ].filter(Boolean).join(" ")}
          icon={<VerifiedRounded />}
          title="¡Deuda saldada!"
        />
      );
    }

    if (phase === "partial") {
      return (
        <StateCard
          action={backToInstallments}
          description={[
            "Tu pago fue aprobado, pero aún queda una deuda",
            remainingBs ? ` de ${formatBolivars(remainingBs)}.` : ".",
            " Revisa tus cuotas para ver el detalle.",
            reportCode ? ` Reporte ${reportCode}.` : "",
          ].join("")}
          icon={<WarningAmberRounded />}
          title="Pago aprobado parcialmente"
        />
      );
    }

    if (phase === "pending") {
      return (
        <ReportSuccess
          rows={[
            ...(reportCode ? [{ label: "Reporte", value: reportCode }] : []),
            ...(paidAmountBs ? [{ label: "Monto reportado", value: formatBolivars(paidAmountBs) }] : []),
            { label: "Pago", value: "Deuda total" },
          ]}
        />
      );
    }

    if (!quote) return <TotalDebtSkeleton />;

    if (!quote.tieneDeuda) {
      return (
        <StateCard
          action={backToInstallments}
          description="No tienes deuda pendiente en esta empresa."
          icon={<TaskAltRounded />}
          title="Estás al día"
        />
      );
    }

    if (quote.tieneReportePendiente) {
      return (
        <StateCard
          action={backToInstallments}
          description="Ya tienes un pago en revisión. Espera a que el equipo lo valide antes de intentar otro."
          icon={<HourglassTopRounded />}
          title="Pago en revisión"
        />
      );
    }

    const bankList = banks.status === "ready" ? banks.banks : [];
    const destination = quote.datosBancarios;
    const destinationBank = destination?.bancoCodigo
      ? bankList.find((bank) => bank.code === destination.bancoCodigo)?.name ?? null
      : null;
    const formValid = banks.status === "ready"
      && /^\d{4}$/.test(senderBank)
      && reportPhonePattern.test(senderPhone)
      && (method === "reporte"
        ? bankReferencePattern.test(bankReference) && Boolean(destination?.telefono)
        : !otpRequested || otpPattern.test(otp));
    const nextAction: Action = method === "reporte" ? "reporte" : otpRequested ? "c2p" : "otp";
    const lockPayer = busy || otpRequested;

    return (
      <Card
        sx={{
          ...panelToBottomSx,
          borderRadius: `${brand.radius.card}px`,
          bgcolor: color.white,
          boxShadow: `0 8px 24px ${alpha(color.navy, 0.08)}`,
        }}
      >
        <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
          <Box
            component="form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (formValid && !busy && !refreshing) void submit(nextAction);
            }}
          >
            <Stack spacing={1.5}>
              <Box sx={{ p: 2, borderRadius: `${brand.radius.card}px`, bgcolor: color.surfaceTint }}>
                <Typography sx={{ color: color.neutral, fontSize: "0.875rem" }}>
                  Total a pagar · {quote.cantidadConsumos} {quote.cantidadConsumos === 1 ? "consumo" : "consumos"}
                </Typography>
                <Typography sx={{ color: color.navy, fontSize: "1.75rem", fontWeight: 700 }}>
                  {formatBolivars(quote.total.bs)}
                </Typography>
                <Typography sx={{ color: color.neutral, fontSize: "0.875rem" }}>
                  {formatUsd(quote.total.usd)}
                </Typography>
                {refreshing && (
                  <Stack direction="row" role="status" spacing={1} sx={{ mt: 1, alignItems: "center" }}>
                    <CircularProgress size={14} />
                    <Typography sx={{ color: color.neutral, fontSize: "0.8125rem" }}>Actualizando monto…</Typography>
                  </Stack>
                )}
              </Box>

              <Box component="details" sx={{ color: color.navy, fontSize: "0.875rem" }}>
                <Box component="summary" sx={{ cursor: "pointer", fontWeight: 600 }}>Ver consumos incluidos</Box>
                <Stack component="ul" spacing={0.5} sx={{ m: 0, mt: 1, pl: 2.5 }}>
                  {quote.consumos.map((item) => (
                    <Typography component="li" key={item.consumptionId} sx={{ fontSize: "0.875rem" }}>
                      {item.label}: {formatBolivars(item.total.bs)}
                    </Typography>
                  ))}
                </Stack>
              </Box>

              <Box component="fieldset" sx={{ m: 0, p: 0, border: 0, minWidth: 0 }}>
                <Typography component="legend" sx={{ mb: 1, color: color.navy, fontSize: "0.9375rem", fontWeight: 600 }}>
                  ¿Cómo quieres pagar?
                </Typography>
                <RadioGroup
                  name="total-debt-method"
                  onChange={(event) => { setMethod(event.target.value as Method); resetAttempt(); setNotice(null); }}
                  sx={{ gap: 1 }}
                  value={method}
                >
                  {methodOptions.map((option) => {
                    const selected = method === option.value;
                    return (
                      <FormControlLabel
                        control={<Radio disabled={busy} sx={{ "&.Mui-checked": { color: color.installmentsPrimary } }} />}
                        key={option.value}
                        label={(
                          <Box>
                            <Typography sx={{ color: color.navy, fontSize: "0.9375rem", fontWeight: 600 }}>{option.title}</Typography>
                            <Typography sx={{ color: color.neutral, fontSize: "0.8125rem" }}>{option.description}</Typography>
                          </Box>
                        )}
                        sx={{
                          m: 0,
                          py: 1,
                          pr: 2,
                          alignItems: "flex-start",
                          borderRadius: `${brand.radius.card}px`,
                          border: "1.5px solid",
                          borderColor: selected ? color.installmentsPrimary : alpha(color.navy, 0.12),
                          bgcolor: selected ? color.surfaceTint : color.white,
                          "& .MuiRadio-root": { mt: -0.5 },
                        }}
                        value={option.value}
                      />
                    );
                  })}
                </RadioGroup>
              </Box>

              {method === "reporte" && (
                destination?.telefono ? (
                  <Box sx={{ p: 2, borderRadius: `${brand.radius.card}px`, border: `1px dashed ${alpha(color.navy, 0.2)}` }}>
                    <Typography sx={{ mb: 1, color: color.navy, fontSize: "0.875rem" }}>
                      Haz el Pago Móvil por <Box component="strong">{formatBolivars(quote.total.bs)}</Box> a estos datos y luego repórtalo:
                    </Typography>
                    <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 2, rowGap: 0.5 }}>
                      {[
                        ["Banco", destination.bancoCodigo ? `${destinationBank ?? "Banco"} (${destination.bancoCodigo})` : null],
                        ["Teléfono", destination.telefono],
                        ["Documento", destination.documento],
                        ["Titular", destination.titular],
                      ].filter((row): row is [string, string] => Boolean(row[1])).map(([label, value]) => (
                        <Fragment key={label}>
                          <Typography component="dt" sx={{ color: color.neutral, fontSize: "0.8125rem" }}>{label}</Typography>
                          <Typography component="dd" sx={{ m: 0, color: color.navy, fontSize: "0.875rem", fontWeight: 600, textAlign: "right" }}>{value}</Typography>
                        </Fragment>
                      ))}
                    </Box>
                  </Box>
                ) : (
                  <Alert severity="warning" sx={{ borderRadius: 3 }}>
                    Los datos para el Pago Móvil no están disponibles. Usa el débito inmediato o inténtalo más tarde.
                  </Alert>
                )
              )}

              {banks.status === "error" ? (
                <Alert
                  action={(
                    <Button color="inherit" onClick={() => { setBanks({ status: "loading" }); setBanksAttempt((n) => n + 1); }} size="small">
                      Reintentar
                    </Button>
                  )}
                  severity="error"
                  sx={{ borderRadius: 3 }}
                >
                  No pudimos cargar la lista de bancos.
                </Alert>
              ) : (
                <TextField
                  disabled={lockPayer || banks.status === "loading"}
                  fullWidth
                  label={method === "reporte" ? "Banco desde el que pagaste" : "Banco desde el que pagarás"}
                  onChange={(event) => setSenderBank(event.target.value)}
                  required
                  select
                  sx={fieldSx}
                  value={senderBank}
                  variant="filled"
                >
                  {bankList.map((bank) => (
                    <MenuItem key={bank.code} value={bank.code}>{bank.name} ({bank.code})</MenuItem>
                  ))}
                </TextField>
              )}

              <TextField
                autoComplete="tel"
                disabled={lockPayer}
                fullWidth
                label="Teléfono afiliado al pago móvil"
                onChange={(event) => setSenderPhone(normalizePhoneInput(event.target.value))}
                required
                slotProps={{ htmlInput: { inputMode: "numeric", maxLength: reportPhoneMaxLength } }}
                sx={fieldSx}
                type="tel"
                value={senderPhone}
                variant="filled"
              />

              <Stack direction="row" spacing={1}>
                <TextField
                  disabled={lockPayer}
                  label="Tipo"
                  onChange={(event) => setDocumentType(event.target.value as PayerDocumentType)}
                  select
                  sx={[fieldSx, { width: 96, flexShrink: 0 }]}
                  value={documentType}
                  variant="filled"
                >
                  {PAYER_DOCUMENT_TYPES.map((type) => (
                    <MenuItem key={type} value={type}>{type}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  autoComplete="off"
                  disabled={lockPayer}
                  fullWidth
                  label="Documento del pagador"
                  onChange={(event) => setDocumentNumber(cleanPayerDocumentNumber(event.target.value))}
                  placeholder="12345678"
                  // Sin maxLength: al pegar "12.345.678" el navegador cortaría antes de quitar los puntos.
                  slotProps={{ htmlInput: { inputMode: "numeric" } }}
                  sx={fieldSx}
                  value={documentNumber}
                  variant="filled"
                />
              </Stack>
              <Typography sx={{ mt: "4px !important", px: 2.5, color: color.neutral, fontSize: "0.75rem" }}>
                Opcional. Si lo dejas vacío usamos tu cédula.
              </Typography>

              {method === "reporte" && (
                <>
                  <TextField
                    disabled={busy}
                    fullWidth
                    label="Fecha del pago"
                    onChange={(event) => { setPaymentDate(event.target.value); keyRef.current = null; }}
                    required
                    slotProps={{ htmlInput: { max: getCaracasCalendarDate() }, inputLabel: { shrink: true } }}
                    sx={fieldSx}
                    type="date"
                    value={paymentDate}
                    variant="filled"
                  />
                  <TextField
                    disabled={busy}
                    fullWidth
                    label="Referencia de pago"
                    onChange={(event) => setBankReference(normalizeReferenceInput(event.target.value))}
                    required
                    slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 20 } }}
                    sx={fieldSx}
                    value={bankReference}
                    variant="filled"
                  />
                </>
              )}

              {method === "c2p" && otpRequested && (
                <TextField
                  autoFocus
                  disabled={busy}
                  fullWidth
                  label="Código OTP"
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 10))}
                  required
                  slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 10, autoComplete: "one-time-code" } }}
                  sx={fieldSx}
                  value={otp}
                  variant="filled"
                />
              )}

              {notice && (
                <Alert role={notice.severity === "error" ? "alert" : "status"} severity={notice.severity} sx={{ borderRadius: 3 }}>
                  {notice.text}
                </Alert>
              )}

              <Button
                disabled={busy || refreshing || !formValid}
                fullWidth
                startIcon={busy ? <CircularProgress color="inherit" size={18} /> : undefined}
                sx={pillSx}
                type="submit"
                variant="contained"
              >
                {busy
                  ? "Procesando…"
                  : nextAction === "reporte"
                    ? "Reportar pago total"
                    : nextAction === "c2p"
                      ? `Pagar ${formatBolivars(quote.total.bs)}`
                      : "Solicitar código"}
              </Button>

              {method === "c2p" && otpRequested && (
                <Button disabled={busy} fullWidth onClick={() => { resetAttempt(); setNotice(null); }} sx={secondaryButtonSx}>
                  Cambiar datos o pedir otro código
                </Button>
              )}
            </Stack>
          </Box>
        </CardContent>
      </Card>
    );
  })();

  return (
    <InstallmentsScreen>
      <Stack spacing={2.5} sx={panelSlotSx}>
        <InstallmentsHeader backHref={installmentsHref} backLabel="Volver a mis cuotas" title="Pagar deuda total" />
        <Box sx={panelSlotSx}>{content}</Box>
      </Stack>
    </InstallmentsScreen>
  );
}
