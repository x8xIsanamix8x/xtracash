"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { CloudOffRounded, HourglassTopRounded, ReplayRounded, TaskAltRounded } from "@mui/icons-material";
import { alpha } from "@mui/material/styles";
import { Alert, Box, Button, Card, CardContent, CircularProgress, Skeleton, Stack } from "@mui/material";

import { formatBolivars } from "@/features/home/presentation";
import { APP_BOTTOM_NAVIGATION_HEIGHT } from "@/components/AppBottomNavigation";
import { WalletAmount, WalletReportForm } from "@/features/marketplace/components/WalletInitialPayment";
import type { WalletReport } from "@/features/marketplace/components/WalletInitialPayment";
import { formatUsdt } from "@/features/marketplace/paymentPresentation";
import { readActiveLineIsTcp } from "@/features/home/activeLineStorage";
import { useBrandTheme } from "@/theme/BrandThemeProvider";
import { getCaracasCalendarDate } from "./calendarDate";
import {
  getPaymentSupportErrorMessage,
  validatePaymentSupportFileMetadata,
} from "./paymentSupport";
import { encodePaymentSupportFile } from "./services/paymentSupport";
import { sessionExpiredUrl } from "@/lib/accessNotificationNavigation";
import { getProfilePersonalInfo } from "@/features/profile/services/profile";

import { InstallmentsHeader } from "./components/InstallmentsHeader";
import { InstallmentsScreen, panelSlotSx, panelToBottomSx } from "./components/InstallmentsScreen";
import { ReportForm } from "./components/ReportForm";
import type { ExpectedAmount } from "./components/ReportForm";
import { ReportFailure, ReportSuccess } from "./components/ReportResult";
import type { ReportSummaryRow } from "./components/ReportResult";
import { getPillButtonSx, StateCard } from "./components/StateCard";
import {
  useConsumptionDetail,
  useInstallmentsCache,
  usePaymentData,
} from "./InstallmentsProvider";
import {
  createAmountBreakdown,
  createPaymentChoices,
  getSelectedOption,
  normalizePaymentSelection,
  paymentBackLink,
  paymentSelectionToQuery,
  supportsPartialAmountOption,
  type PaymentOrigin,
} from "./paymentOptions";
import { getWalletOffer } from "./paymentInstructions";
import type { PaymentSelection } from "./paymentOptions";
import { createConsumptionDetailViewModel } from "./presentation";
import {
  formatAmountInput,
  formatPayerDocument,
  normalizeDocumentInput,
  normalizePhoneInput,
  normalizeReferenceInput,
  parseAmountInput,
  toCreateReportRequest,
  toWalletReportRequest,
  validatePaymentDate,
  validateReportForm,
} from "./reportForm";
import type { ReportFormErrors, ReportFormField, ReportFormValues } from "./reportForm";
import {
  createSuccessRows,
  createWalletSuccessRows,
  formatReportedInstallments,
  getReportFailure,
  getWalletReportMessage,
} from "./reportOutcome";
import {
  createInstallmentReport,
  createWalletInstallmentReport,
  getPaymentData,
  InstallmentsServiceError,
} from "./services/installments";
import type { PaymentQuote } from "./types";

type DatedQuote = Readonly<{
  date: string;
  status: "ready" | "error" | "rate_unavailable";
  quote?: PaymentQuote;
}>;

type FailureScreen = Readonly<{
  reason: string;
  canRetry: boolean;
  showSupport: boolean;
  attemptedAmount: string | null;
}>;

type Phase = "form" | "submitting" | "success" | "failure";

function ReportSkeleton() {
  return (
    <Stack aria-busy="true" aria-label="Cargando el reporte de pago" role="status" spacing={1.5}>
      <Skeleton animation="wave" height={140} sx={{ borderRadius: 4 }} variant="rounded" />
      {[0, 1, 2, 3].map((key) => (
        <Skeleton animation="wave" height={50} key={key} sx={{ borderRadius: 99 }} variant="rounded" />
      ))}
    </Stack>
  );
}

type PaymentReportViewProps = Readonly<{
  consumptionId: string;
  requestedSelection: PaymentSelection | null;
  origin: PaymentOrigin;
  /** `?method=wallet`: el reporte del pago con wallet USDT (1dfppz4ky1p). */
  walletRequested?: boolean;
}>;

const walletBlue = "#2751E6";

export function PaymentReportView({
  consumptionId,
  requestedSelection,
  origin,
  walletRequested = false,
}: PaymentReportViewProps) {
  const { brand, brandId } = useBrandTheme();
  const pillSx = getPillButtonSx(brand.color.installmentsPrimary);
  const router = useRouter();
  const detail = useConsumptionDetail(consumptionId);
  const todayData = usePaymentData(consumptionId);
  const { invalidate, paymentSelections } = useInstallmentsCache();

  const [today] = useState(getCaracasCalendarDate);
  const [values, setValues] = useState<ReportFormValues>({
    senderBank: "",
    bankReference: "",
    paymentDate: today,
    payerDocument: "",
    senderPhone: "",
    amount: "",
    confirmed: false,
  });
  const [amountTouched, setAmountTouched] = useState(false);
  // Documento del cliente para prellenar; no pisa lo que el usuario ya escribió.
  const [profileDocument, setProfileDocument] = useState<string | null>(null);
  const [documentTouched, setDocumentTouched] = useState(false);
  const [errors, setErrors] = useState<ReportFormErrors>({});
  const [focusRequest, setFocusRequest] = useState(0);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string>();
  const [formMessage, setFormMessage] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [successRows, setSuccessRows] = useState<readonly ReportSummaryRow[]>([]);
  const [failure, setFailure] = useState<FailureScreen | null>(null);
  const [datedQuote, setDatedQuote] = useState<DatedQuote | null>(null);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const submitControllerRef = useRef<AbortController | null>(null);

  // "Volver a cuotas" del resultado: a la lista o al detalle, según desde dónde se abrió el pago.
  const detailHref = paymentBackLink(consumptionId, origin).href;
  const todayQuote = todayData.status === "ready" ? todayData.data.quote : null;
  const minDate = detail.status === "ready" ? detail.data.consumption.consumedOn : today;
  const dateIsValid = validatePaymentDate(values.paymentDate, { today, minDate }) === null;
  const needsDatedQuote = todayQuote !== null
    && dateIsValid
    && values.paymentDate !== todayQuote.paymentDate;

  useEffect(() => {
    const controller = new AbortController();
    getProfilePersonalInfo(controller.signal)
      .then((info) => setProfileDocument(formatPayerDocument(info.documentType, info.documentNumber)))
      // Sin perfil el campo queda vacío y el usuario lo escribe.
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // Con otra fecha, el monto se recalcula con la tasa de ese día (pausa corta al escribir).
  useEffect(() => {
    if (!needsDatedQuote) return;
    const date = values.paymentDate;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getPaymentData(consumptionId, date, controller.signal)
        .then((data) => setDatedQuote({ date, status: "ready", quote: data.quote }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          const type = error instanceof InstallmentsServiceError ? error.type : "server";
          if (type === "aborted") return;
          if (type === "unauthenticated") {
            router.replace(sessionExpiredUrl);
            return;
          }
          setDatedQuote({ date, status: type === "rate_unavailable" ? "rate_unavailable" : "error" });
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [consumptionId, needsDatedQuote, quoteAttempt, router, values.paymentDate]);

  useEffect(() => () => submitControllerRef.current?.abort(), []);

  if (phase === "success") {
    return (
      <InstallmentsScreen>
        <Stack spacing={2.5}>
          <InstallmentsHeader title="Reportar pago" />
          <ReportSuccess rows={successRows} />
        </Stack>
      </InstallmentsScreen>
    );
  }

  if (
    (detail.status === "error" && detail.error === "not_found")
    || (todayData.status === "error" && todayData.error === "not_found")
  ) {
    notFound();
  }

  const allowPartialAmount = todayQuote !== null && supportsPartialAmountOption(brandId, todayQuote, readActiveLineIsTcp());
  const choices = todayQuote ? createPaymentChoices(todayQuote, { allowPartialAmount }) : null;
  const selection = choices
    ? normalizePaymentSelection(choices, requestedSelection ?? paymentSelections[consumptionId])
    : null;
  const isPartialAmount = selection?.option === "MONTO";
  // Solo con `?method=wallet` y si Core la ofrece para esta opción (nunca en MONTO); si no, el reporte en bolívares.
  const walletOffer = !isPartialAmount && walletRequested && todayQuote && selection && todayData.status === "ready"
    ? getWalletOffer(todayData.data.wallet, getSelectedOption(todayQuote, selection))
    : null;
  const instructionsHref = selection
    ? `/installments/${consumptionId}/payment?${paymentSelectionToQuery(selection, origin)}${walletOffer ? "&method=wallet" : ""}`
    : detailHref;

  const activeQuote = !dateIsValid
    ? null
    : values.paymentDate === todayQuote?.paymentDate
      ? todayQuote
      : datedQuote?.date === values.paymentDate && datedQuote.status === "ready"
        ? datedQuote.quote ?? null
        : null;
  const option = activeQuote && selection ? getSelectedOption(activeQuote, selection) : null;
  const expected: ExpectedAmount = !dateIsValid
    ? { status: "idle" }
    : option
      ? { status: "ready", amountBs: option.total.bs }
      : datedQuote?.date === values.paymentDate && datedQuote.status === "rate_unavailable"
        ? { status: "rate_unavailable" }
        : datedQuote?.date === values.paymentDate && datedQuote.status === "error"
          ? { status: "error", retry: () => { setDatedQuote(null); setQuoteAttempt((n) => n + 1); } }
          : { status: "loading" };
  const expectedAmountBs = expected.status === "ready" ? expected.amountBs : null;
  const amountInput = isPartialAmount || amountTouched
    ? values.amount
    : expectedAmountBs ? formatAmountInput(expectedAmountBs) : "";
  const documentInput = documentTouched ? values.payerDocument : profileDocument ?? "";

  const change = (field: ReportFormField, value: string | boolean) => {
    setFormMessage("");
    if (field === "amount") setAmountTouched(true);
    if (field === "payerDocument") setDocumentTouched(true);
    const nextValue = field === "bankReference"
      ? normalizeReferenceInput(String(value))
      : field === "senderPhone"
        ? normalizePhoneInput(String(value))
        : field === "payerDocument"
          ? normalizeDocumentInput(String(value))
          : value;
    setValues((current) => ({ ...current, [field]: nextValue }));
    setErrors((current) => {
      const next = { ...current, [field]: undefined };
      if (field === "paymentDate") {
        next.paymentDate = validatePaymentDate(String(value), { today, minDate }) ?? undefined;
      }
      return next;
    });
  };

  const selectReceipt = (file: File) => {
    const error = validatePaymentSupportFileMetadata(file);
    if (error) {
      setReceiptFile(null);
      setReceiptError(getPaymentSupportErrorMessage(error));
      return;
    }
    setReceiptFile(file);
    setReceiptError(undefined);
  };

  const submit = async () => {
    // El ref se actualiza al instante: evita dos envíos con doble clic.
    if (
      submitControllerRef.current
      || !selection
      || detail.status !== "ready"
      || todayData.status !== "ready"
    ) {
      return;
    }
    const formValues: ReportFormValues = { ...values, amount: amountInput, payerDocument: documentInput };
    const nextErrors = validateReportForm(formValues, {
      sourceBanks: todayData.data.sourceBanks,
      today,
      minDate,
      expectedAmountBs: isPartialAmount ? null : expectedAmountBs,
      isPartialAmount,
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || receiptError) {
      setFocusRequest((current) => current + 1);
      return;
    }

    const controller = new AbortController();
    submitControllerRef.current = controller;
    setFormMessage("");
    setPhase("submitting");

    try {
      const receipt = receiptFile
        ? await encodePaymentSupportFile(receiptFile, controller.signal)
        : undefined;
      const result = await createInstallmentReport(
        consumptionId,
        toCreateReportRequest(formValues, selection, receipt),
        controller.signal,
      );
      setSuccessRows(createSuccessRows({
        consumptionLabel: detail.data.consumption.label,
        installmentsLabel: isPartialAmount
          ? "Abono parcial"
          : formatReportedInstallments(option?.installments ?? []),
        senderBank: formValues.senderBank,
        sourceBanks: todayData.data.sourceBanks,
        bankReference: formValues.bankReference,
        payerDocument: formValues.payerDocument,
        senderPhone: formValues.senderPhone,
        result,
      }));
      setReceiptFile(null);
      setPhase("success");
      // Las cuotas pasan a "En revisión": se vuelven a pedir al volver a Mis cuotas.
      invalidate();
    } catch (error) {
      if (controller.signal.aborted) return;
      const serviceError = error instanceof InstallmentsServiceError ? error : null;
      const type = serviceError?.type ?? (receiptFile ? "invalid_support" : "server");
      if (type === "aborted") return;
      if (type === "unauthenticated") {
        router.replace(sessionExpiredUrl);
        return;
      }

      const outcome = getReportFailure(type, {
        expectedAmountBs: serviceError?.expectedAmountBs ?? null,
        reportedAmountBs: serviceError?.reportedAmountBs ?? null,
      });
      if (outcome.kind === "form") {
        if (outcome.field === "receipt") {
          setReceiptFile(null);
          setReceiptError(outcome.message);
        } else if (outcome.field === "paymentDate") {
          setErrors({ paymentDate: outcome.message });
          setFocusRequest((current) => current + 1);
        } else {
          setFormMessage(outcome.message);
        }
        setPhase("form");
        return;
      }

      const attempted = parseAmountInput(formValues.amount);
      setFailure({
        reason: outcome.reason,
        canRetry: outcome.canRetry,
        showSupport: outcome.showSupport,
        attemptedAmount: attempted ? formatBolivars(attempted) : null,
      });
      setPhase("failure");
    } finally {
      if (submitControllerRef.current === controller) submitControllerRef.current = null;
    }
  };

  const submitWallet = async (pago: WalletReport | null) => {
    if (
      !pago
      || submitControllerRef.current
      || !selection
      || detail.status !== "ready"
      || todayQuote === null
    ) {
      return;
    }
    const controller = new AbortController();
    submitControllerRef.current = controller;
    setFormMessage("");
    setPhase("submitting");

    try {
      const result = await createWalletInstallmentReport(
        consumptionId,
        toWalletReportRequest(selection, pago),
        controller.signal,
      );
      setSuccessRows(createWalletSuccessRows({
        consumptionLabel: detail.data.consumption.label,
        installmentsLabel: formatReportedInstallments(getSelectedOption(todayQuote, selection)?.installments ?? []),
        walletOrigen: pago.walletOrigen,
        hashTransaccion: pago.hashTransaccion,
        montoUsdt: pago.montoUsdt,
        result,
      }));
      setPhase("success");
      invalidate();
    } catch (error) {
      if (controller.signal.aborted) return;
      const serviceError = error instanceof InstallmentsServiceError ? error : null;
      const type = serviceError?.type ?? "server";
      if (type === "aborted") return;
      if (type === "unauthenticated") {
        router.replace(sessionExpiredUrl);
        return;
      }

      // Lo que se corrige en el formulario queda arriba de él; lo demás, en la pantalla de error.
      const outcome = getReportFailure(type, { expectedAmountBs: null, reportedAmountBs: null });
      const message = getWalletReportMessage(type, serviceError?.minimumUsdt ?? null)
        ?? (outcome.kind === "form" ? outcome.message : null);
      if (message !== null || outcome.kind === "form") {
        setFormMessage(message ?? "Revisa los datos e inténtalo nuevamente.");
        setPhase("form");
        return;
      }
      setFailure({
        reason: outcome.reason,
        canRetry: outcome.canRetry,
        showSupport: outcome.showSupport,
        attemptedAmount: formatUsdt(String(pago.montoUsdt)),
      });
      setPhase("failure");
    } finally {
      if (submitControllerRef.current === controller) submitControllerRef.current = null;
    }
  };

  const content = (() => {
    if (phase === "failure" && failure) {
      return (
        <ReportFailure
          attemptedAmount={failure.attemptedAmount}
          canRetry={failure.canRetry}
          detailHref={detailHref}
          onRetry={() => setPhase("form")}
          reason={failure.reason}
          supportHref={failure.showSupport ? "/help" : undefined}
        />
      );
    }

    if (detail.status === "loading" || todayData.status === "loading") return <ReportSkeleton />;

    if (detail.status === "error" || todayData.status === "error") {
      return (
        <StateCard
          action={(
            <Button
              onClick={() => {
                if (detail.status === "error") detail.retry();
                if (todayData.status === "error") todayData.retry();
              }}
              startIcon={<ReplayRounded />}
              sx={pillSx}
              variant="contained"
            >
              Reintentar
            </Button>
          )}
          description="Ocurrió un problema al preparar el reporte. Inténtalo nuevamente."
          icon={<CloudOffRounded />}
          title="No pudimos cargar el reporte"
        />
      );
    }

    const viewModel = createConsumptionDetailViewModel(detail.data);
    if (!choices || !selection || viewModel.isPaid) {
      return (
        <StateCard
          action={(
            <Button component={Link} href="/installments" sx={pillSx} variant="contained">
              Ver mis cuotas
            </Button>
          )}
          description="Este consumo no tiene pagos pendientes."
          icon={<TaskAltRounded />}
          title="Estás al día"
        />
      );
    }
    if (viewModel.hasPaymentInReview) {
      return (
        <StateCard
          action={(
            <Button component={Link} href="/installments" sx={pillSx} variant="contained">
              Ver mis cuotas
            </Button>
          )}
          description="Ya tienes un pago en validación para este consumo. Espera a que el equipo lo revise."
          icon={<HourglassTopRounded />}
          title="Pago en revisión"
        />
      );
    }

    const todayOption = getSelectedOption(todayData.data.quote, selection);
    const payingLabel = isPartialAmount
      ? "Abono parcial · comisiones → intereses → mora → capital"
      : createAmountBreakdown(option ?? todayOption!).description;

    if (walletOffer) {
      const submitting = phase === "submitting";
      // Sin el panel blanco: como la inicial con wallet, sus tarjetas van sobre el fondo de la pantalla.
      return (
        <Stack spacing={1.5}>
          {formMessage && (
            <Alert role="alert" severity="error" sx={{ borderRadius: 3 }}>{formMessage}</Alert>
          )}
          <WalletAmount
            concept={formatReportedInstallments(todayOption?.installments ?? [])}
            minimum
            wallet={walletOffer}
          />
          <WalletReportForm
            disabled={submitting}
            minimum
            renderSubmit={(validate) => (
              <Stack
                spacing={0.5}
                sx={{
                  position: "sticky",
                  bottom: `calc(${APP_BOTTOM_NAVIGATION_HEIGHT}px + env(safe-area-inset-bottom))`,
                  zIndex: 2,
                  mx: { xs: -2, sm: -3 },
                  px: { xs: 2, sm: 3 },
                  py: 1.5,
                  bgcolor: brand.color.surfaceTint,
                  boxShadow: "0 -10px 16px -14px rgba(23, 23, 23, .45)",
                }}
              >
                <Button
                  disabled={submitting}
                  fullWidth
                  onClick={() => void submitWallet(validate())}
                  startIcon={submitting ? <CircularProgress color="inherit" size={18} /> : undefined}
                  sx={{
                    minHeight: 56,
                    borderRadius: 99,
                    bgcolor: walletBlue,
                    fontSize: "1rem",
                    fontWeight: 800,
                    boxShadow: "none",
                    "&:hover": { bgcolor: "#2148D2", boxShadow: "none" },
                    "&.Mui-disabled": { bgcolor: "#D5D5DE", color: "#4A4A55" },
                  }}
                  variant="contained"
                >
                  {submitting ? "Enviando…" : "Reportar pago con wallet"}
                </Button>
                <Button
                  component={Link}
                  fullWidth
                  href={detailHref}
                  sx={{ minHeight: 44, borderRadius: 99, color: brand.color.navy, fontWeight: 600 }}
                >
                  Volver a cuotas
                </Button>
              </Stack>
            )}
            today={today}
            wallet={walletOffer}
          />
        </Stack>
      );
    }

    return (
      <Card
        sx={{
          ...panelToBottomSx,
          borderRadius: `${brand.radius.card}px`,
          bgcolor: brand.color.white,
          boxShadow: `0 8px 24px ${alpha(brand.color.navy, 0.08)}`,
        }}
      >
        <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
          {formMessage && (
            <Alert role="alert" severity="error" sx={{ mb: 1.5, borderRadius: 3 }}>{formMessage}</Alert>
          )}
          <ReportForm
            amountInput={amountInput}
            detailHref={detailHref}
            errors={errors}
            expected={expected}
            focusRequest={focusRequest}
            header={viewModel.header}
            isPartialAmount={isPartialAmount}
            minDate={minDate}
            onChange={change}
            onReceiptRemove={() => {
              setReceiptFile(null);
              setReceiptError(undefined);
            }}
            onReceiptSelect={selectReceipt}
            onSubmit={() => void submit()}
            payingLabel={payingLabel}
            receiptError={receiptError}
            receiptFile={receiptFile}
            sourceBanks={todayData.data.sourceBanks}
            submitting={phase === "submitting"}
            today={today}
            values={{ ...values, payerDocument: documentInput }}
          />
        </CardContent>
      </Card>
    );
  })();

  return (
    <InstallmentsScreen>
      <Stack spacing={2.5} sx={panelSlotSx}>
        <InstallmentsHeader backHref={instructionsHref} backLabel="Volver a las instrucciones" title="Reportar pago" />
        <Box sx={panelSlotSx}>{content}</Box>
      </Stack>
    </InstallmentsScreen>
  );
}
