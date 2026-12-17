"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { ChevronLeftRounded, ErrorOutlineRounded } from "@mui/icons-material";
import {
  Box,
  Button,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";

import { AppBackButton } from "@/components/AppBackButton";
import {
  APP_BOTTOM_NAVIGATION_HEIGHT,
  AppBottomNavigation,
  appDestinationHref,
  type AppDestination,
} from "@/components/AppBottomNavigation";
import { MobilePaymentGuide } from "./components/MobilePaymentGuide";
import { sessionExpiredUrl } from "@/lib/accessNotificationNavigation";
import { useBrandTheme } from "@/theme/BrandThemeProvider";
import { getWalletLines } from "@/features/home/services/newBusinessHome";
import type { WalletCompanyLine } from "@/features/home/walletLines";
import {
  getMobilePaymentRestrictionMessage,
  isMobilePaymentAccessAllowed,
} from "./accessStatus";
import { getProfilePersonalInfo, ProfileServiceError } from "@/features/profile/services/profile";
import type { ProfilePersonalInfo } from "@/features/profile/types";
import {
  DirectoryDialog,
  type DirectoryFocusDestination,
  type DirectoryFocusRequest,
} from "./components/DirectoryDialog";
import { PasteOrQrDialog } from "./components/PasteOrQrDialog";
import { RecipientDetailsStep } from "./components/RecipientDetailsStep";
import { ReviewStep } from "./components/ReviewStep";
import { TransferResultView } from "./components/TransferResultView";
import {
  parsePastedPaymentData,
  type ParsedPaymentClipboard,
} from "./parsePastedPaymentData";
import {
  formatAmountOnBlur,
  formatBsAmount,
  formatPercentage,
  formatRateLabel,
  getBank,
  normalizeVenezuelanPhone,
  parseAmountToMinorUnits,
  tcpReceivedLabel,
} from "./format";
import {
  getMobilePaymentNavigationDecision,
  hasMobilePaymentProgress,
} from "./navigation";
import { recipientDataFromContact } from "./recipientDraft";
import {
  previewAvailableBs,
  previewBanks,
  previewContacts,
} from "./previewContext";
import {
  confirmMobilePayment,
  deleteDirectoryContact,
  getMobilePaymentContext,
  initiateMobilePayment,
  MobilePaymentServiceError,
  quoteMobilePayment,
  type MobilePaymentQuote,
} from "./services/mobilePayment";
import type {
  Bank,
  DetailsErrors,
  DetailsField,
  DirectoryContact,
  DirectoryStatus,
  InitiatedPayment,
  ManualRecipientData,
  MobilePaymentAccessStatus,
  MobilePaymentStep,
  PaymentPurposeDraft,
  RecipientMode,
  ResolvedRecipient,
  TransferResult,
  TransferResultStatus,
} from "./types";
import { isValidLineId, readActiveLineId, writeActiveLineId } from "@/features/home/activeLineStorage";
import { validateDetails } from "./validation";

type PaymentContextStatus = "loading" | "ready" | "preview" | "error" | "select-line";

const enableLocalPreview = process.env.NODE_ENV === "development";

const initialManualRecipient: ManualRecipientData = {
  bankCode: "",
  documentType: "V",
  documentNumber: "",
  phone: "",
  saveToDirectory: false,
  name: "",
};

const successfulStatuses = new Set([
  "CONFIRMADA",
  "CONFIRMADO",
  "EXITOSA",
  "EXITOSO",
]);
const processingStatuses = new Set([
  "INICIADA",
  "CREADA",
  "CREADO",
  "PROCESANDO",
  "EN_PROCESO",
  "ACEPTADA",
  "PENDIENTE",
  "PENDIENTE_CONFIRMACION",
]);
const rejectedStatuses = new Set([
  "RECHAZADA",
  "RECHAZADO",
  "FALLIDA",
  "FALLIDO",
]);

function mapTransferStatus(value: string): TransferResultStatus | null {
  const status = value.trim().toUpperCase();
  if (successfulStatuses.has(status)) return "success";
  if (processingStatuses.has(status)) return "processing";
  if (rejectedStatuses.has(status)) return "rejected";
  return null;
}

function serviceErrorMessage(error: MobilePaymentServiceError) {
  if (error.accessStatus !== null) {
    return getMobilePaymentRestrictionMessage(error.accessStatus)
      ?? "No puedes solicitar un Pago Móvil en este momento.";
  }
  if (error.type === "business") {
    return "La operación no cumple las condiciones actuales de tu financiamiento.";
  }
  if (error.type === "conflict") {
    return "La operación cambió de estado. Revisa los datos antes de continuar.";
  }
  if (error.type === "not_found") {
    return "No encontramos la operación solicitada.";
  }
  if (error.type === "invalid") {
    return "No pudimos validar la información recibida. Inténtalo nuevamente.";
  }
  return "No pudimos comunicarnos con el servicio. Inténtalo nuevamente.";
}

function initiationErrorMessage(error: MobilePaymentServiceError) {
  if (error.detail) {
    return error.detail;
  }

  if (error.type === "conflict") {
    return "El monto más la comisión puede superar tu disponible. Reduce el monto y pulsa Continuar para intentarlo nuevamente.";
  }

  return serviceErrorMessage(error);
}


const SELF_ACCOUNT_BANK_STORAGE_KEY = "impulsate.mobilePayment.selfBankCode";

function readStoredSelfBankCode(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(SELF_ACCOUNT_BANK_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeStoredSelfBankCode(bankCode: string) {
  if (typeof window === "undefined") return;
  try {
    if (bankCode) {
      window.sessionStorage.setItem(SELF_ACCOUNT_BANK_STORAGE_KEY, bankCode);
    } else {
      window.sessionStorage.removeItem(SELF_ACCOUNT_BANK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function MobilePaymentView() {
  const router = useRouter();
  const { brand, brandId, setBrandId } = useBrandTheme();
  const [contextStatus, setContextStatus] =
    useState<PaymentContextStatus>("loading");
  const [step, setStep] = useState<MobilePaymentStep>("details");
  const [recipientMode, setRecipientMode] = useState<RecipientMode>("manual");
  const [manualRecipient, setManualRecipient] =
    useState<ManualRecipientData>(initialManualRecipient);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<PaymentPurposeDraft>({ concept: "", iconId: null });
  const [amount, setAmount] = useState("");
  const [availableMinorUnits, setAvailableMinorUnits] = useState(0);
  const [availableLabel, setAvailableLabel] = useState("Bs. 0,00");
  const [accessStatus, setAccessStatus] =
    useState<MobilePaymentAccessStatus>("active");
  const [isTcp, setIsTcp] = useState(false);
  const [paymentLineId, setPaymentLineId] = useState<string | null>(null);
  const [paymentBrandId, setPaymentBrandId] = useState<string>("default");
  const [selectableLines, setSelectableLines] = useState<readonly WalletCompanyLine[]>([]);
  const [banks, setBanks] = useState<readonly Bank[]>([]);
  const [detailsErrors, setDetailsErrors] = useState<DetailsErrors>({});
  const [focusField, setFocusField] = useState<DetailsField | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [lineError, setLineError] = useState("");
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [pasteOrQrMode, setPasteOrQrMode] = useState<"paste" | "qr" | null>(null);
  const [selfProfile, setSelfProfile] = useState<ProfilePersonalInfo | null>(null);
  const [isLoadingSelfProfile, setIsLoadingSelfProfile] = useState(false);
  const selfProfileAbortRef = useRef<AbortController | null>(null);
  const [liveQuote, setLiveQuote] = useState<MobilePaymentQuote | null>(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [suppressDirectoryFocusRestore, setSuppressDirectoryFocusRestore] =
    useState(false);
  const [directoryEntries, setDirectoryEntries] =
    useState<readonly DirectoryContact[]>([]);
  const [directoryStatus, setDirectoryStatus] =
    useState<DirectoryStatus>("loading");
  const [contactToDeleteId, setContactToDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeletingContact, setIsDeletingContact] = useState(false);
  const [suppressDeleteFocusRestore, setSuppressDeleteFocusRestore] =
    useState(false);
  const [directoryFocusRequest, setDirectoryFocusRequest] =
    useState<DirectoryFocusRequest | null>(null);
  const [isInitiating, setIsInitiating] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [initiatedPayment, setInitiatedPayment] =
    useState<InitiatedPayment | null>(null);
  const [transferResult, setTransferResult] = useState<TransferResult | null>(null);
  const [navigationNotice, setNavigationNotice] = useState("");
  const [pendingDestination, setPendingDestination] =
    useState<AppDestination | null>(null);
  const contextRequestRef = useRef<AbortController | null>(null);
  const paymentRequestRef = useRef<AbortController | null>(null);
  const deleteRequestRef = useRef<AbortController | null>(null);
  const pendingDeleteFocusRef = useRef<DirectoryFocusDestination | null>(null);
  const focusRequestIdRef = useRef(0);
  const reviewTitleRef = useRef<HTMLHeadingElement>(null);
  const detailsTitleRef = useRef<HTMLHeadingElement>(null);
  const resultTitleRef = useRef<HTMLHeadingElement>(null);
  const paymentContentRef = useRef<HTMLElement>(null);

  const selectedContact = useMemo(
    () => directoryEntries.find((contact) => contact.id === selectedContactId) ?? null,
    [directoryEntries, selectedContactId],
  );
  const contactToDelete = useMemo(
    () => directoryEntries.find((contact) => contact.id === contactToDeleteId) ?? null,
    [contactToDeleteId, directoryEntries],
  );

  const resolvedRecipient = useMemo<ResolvedRecipient | null>(() => {
    if (recipientMode === "directory" && selectedContact) {
      return {
        id: selectedContact.id,
        name: selectedContact.name,
        bankCode: selectedContact.bankCode,
        documentType: selectedContact.documentType,
        documentNumber: selectedContact.documentNumber,
        phone: selectedContact.phone,
        saveToDirectory: false,
      };
    }

    if (recipientMode === "self") {
      const fallbackName = manualRecipient.name.trim()
        || selfProfile?.fullName.trim()
        || `${manualRecipient.documentType}-${manualRecipient.documentNumber}`;
      return {
        id: null,
        name: fallbackName,
        bankCode: manualRecipient.bankCode,
        documentType: manualRecipient.documentType,
        documentNumber: manualRecipient.documentNumber,
        phone: manualRecipient.phone,
        saveToDirectory: false,
      };
    }

    if (recipientMode === "manual" || recipientMode === "choice") {
      const fallbackName = manualRecipient.name.trim()
        || (manualRecipient.documentNumber
          ? `${manualRecipient.documentType}-${manualRecipient.documentNumber}`
          : "");
      return {
        id: null,
        name: fallbackName,
        bankCode: manualRecipient.bankCode,
        documentType: manualRecipient.documentType,
        documentNumber: manualRecipient.documentNumber,
        phone: manualRecipient.phone,
        saveToDirectory: manualRecipient.saveToDirectory,
      };
    }

    return null;
  }, [manualRecipient, recipientMode, selectedContact, selfProfile]);

  const loadPaymentContext = useCallback(() => {
    contextRequestRef.current?.abort();
    const controller = new AbortController();
    contextRequestRef.current = controller;

    const showLocalPreview = () => {
      setAvailableMinorUnits(parseAmountToMinorUnits(previewAvailableBs) ?? 0);
      setAvailableLabel(formatBsAmount(previewAvailableBs));
      setAccessStatus("active");
      setBanks(previewBanks);
      setDirectoryEntries(previewContacts);
      setDirectoryStatus("ready");
      setContextStatus("preview");
    };

    void (async () => {
      try {
        let requestedLineId = new URLSearchParams(window.location.search).get("lineaId");
        if (isValidLineId(requestedLineId)) {
          writeActiveLineId(requestedLineId);
        } else if (!requestedLineId) {
          const lines = await getWalletLines(controller.signal);
          if (controller.signal.aborted) return;
          const storedLineId = readActiveLineId();
          const matchedStored = storedLineId ? lines.find((line) => line.lineaId === storedLineId) : null;
          if (matchedStored) {
            requestedLineId = matchedStored.lineaId;
          } else if (lines.length > 1) {
            setSelectableLines(lines);
            setContextStatus("select-line");
            return;
          } else {
            requestedLineId = lines[0]?.lineaId ?? null;
          }
        }
        const paymentContext = await getMobilePaymentContext(controller.signal, requestedLineId);
        if (controller.signal.aborted) return;

        const nextAvailableMinorUnits = parseAmountToMinorUnits(
          paymentContext.availableBs,
        );
        if (nextAvailableMinorUnits === null) {
          if (enableLocalPreview) showLocalPreview();
          else setContextStatus("error");
          return;
        }

        setAvailableMinorUnits(nextAvailableMinorUnits);
        setAvailableLabel(formatBsAmount(paymentContext.availableBs));
        setAccessStatus(paymentContext.accessStatus);
        setIsTcp(paymentContext.isTcp);
        setPaymentLineId(paymentContext.lineaId);
        setPaymentBrandId(paymentContext.brandId);
        setBrandId(paymentContext.brandId);
        setBanks(paymentContext.banks);
        setDirectoryEntries(paymentContext.contacts);
        setDirectoryStatus(paymentContext.contacts.length > 0 ? "ready" : "empty");
        setContextStatus("ready");
      } catch (error) {
        if (controller.signal.aborted) return;
        if (
          error instanceof MobilePaymentServiceError
          && error.type === "unauthenticated"
        ) {
          router.replace(sessionExpiredUrl);
          return;
        }
        if (
          error instanceof MobilePaymentServiceError
          && error.type === "aborted"
        ) {
          return;
        }

        if (enableLocalPreview) {
          showLocalPreview();
        } else {
          setDirectoryStatus("error");
          setContextStatus("error");
        }
      } finally {
        if (contextRequestRef.current === controller) {
          contextRequestRef.current = null;
        }
      }
    })();
  }, [router, setBrandId]);

  useEffect(() => {
    void loadPaymentContext();
    return () => {
      contextRequestRef.current?.abort();
      paymentRequestRef.current?.abort();
      deleteRequestRef.current?.abort();
    };
  }, [loadPaymentContext]);

  const parsedAmountMinorUnits = useMemo(() => parseAmountToMinorUnits(amount), [amount]);

  useEffect(() => {
    if (
      contextStatus !== "ready"
      || step !== "details"
      || isTcp
      || (recipientMode !== "directory" && recipientMode !== "self")
      || parsedAmountMinorUnits === null
      || parsedAmountMinorUnits <= 0
    ) {
      setLiveQuote(null);
      setIsQuoting(false);
      setQuoteError(null);
      return;
    }

    if (parsedAmountMinorUnits > availableMinorUnits) {
      setLiveQuote(null);
      setIsQuoting(false);
      setQuoteError("El monto supera tu disponible.");
      return;
    }

    const controller = new AbortController();
    setIsQuoting(true);
    setQuoteError(null);

    const timer = window.setTimeout(() => {
      void quoteMobilePayment(parsedAmountMinorUnits, paymentLineId, controller.signal)
        .then((quote) => {
          if (controller.signal.aborted) return;
          setLiveQuote(quote);
          setQuoteError(null);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setLiveQuote(null);
          if (error instanceof MobilePaymentServiceError && error.type === "conflict" && error.detail) {
            setQuoteError(error.detail);
          } else {
            setQuoteError(null);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsQuoting(false);
          }
        });
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [availableMinorUnits, contextStatus, isTcp, parsedAmountMinorUnits, paymentLineId, recipientMode, step]);

  useEffect(() => {
    if (contextStatus !== "ready" && contextStatus !== "preview") return;

    let contentAnimationFrame: number | null = null;
    const layoutAnimationFrame = window.requestAnimationFrame(() => {
      contentAnimationFrame = window.requestAnimationFrame(() => {
        if (step === "result") {
          paymentContentRef.current?.scrollIntoView({
            block: "start",
            behavior: "auto",
          });
          resultTitleRef.current?.focus({ preventScroll: true });
          return;
        }

        window.scrollTo({ top: 0, behavior: "auto" });
        if (step === "details") {
          detailsTitleRef.current?.focus({ preventScroll: true });
        } else {
          reviewTitleRef.current?.focus({ preventScroll: true });
        }
      });
    });

    return () => {
      window.cancelAnimationFrame(layoutAnimationFrame);
      if (contentAnimationFrame !== null) {
        window.cancelAnimationFrame(contentAnimationFrame);
      }
    };
  }, [contextStatus, step]);

  useEffect(() => {
    return () => {
      selfProfileAbortRef.current?.abort();
    };
  }, []);

  const clearDetailsError = (field: DetailsField) => {
    setDetailsErrors((current) => ({ ...current, [field]: undefined }));
    setLineError("");
  };

  const openDirectory = () => {
    selfProfileAbortRef.current?.abort();
    setIsLoadingSelfProfile(false);
    setIsDirectoryOpen(true);
    clearDetailsError("recipient");
  };

  const applySelfProfile = useCallback((profile: ProfilePersonalInfo) => {
    const normalizedDocType = profile.documentType.trim().toUpperCase().startsWith("J") ? "J" : "V";
    const normalizedDocNumber = profile.documentNumber
      .replace(/\D/g, "")
      .replace(/^0+(?=\d)/, "")
      .slice(0, 9);
    const normalizedPhone = normalizeVenezuelanPhone(profile.phone);
    const storedBank = readStoredSelfBankCode();
    const validStoredBank = banks.some((b) => b.code === storedBank) ? storedBank : "";

    setSelectedContactId(null);
    setManualRecipient({
      bankCode: validStoredBank,
      documentType: normalizedDocType,
      documentNumber: normalizedDocNumber,
      phone: normalizedPhone,
      saveToDirectory: false,
      name: profile.fullName.trim(),
    });
    setRecipientMode("self");
    setDetailsErrors((current) => (current.amount ? { amount: current.amount } : {}));
    setFocusField(null);
    setLineError("");
  }, [banks]);

  const selectSelfAccount = useCallback(() => {
    if (recipientMode === "self") {
      selfProfileAbortRef.current?.abort();
      setIsLoadingSelfProfile(false);
      setRecipientMode("manual");
      setManualRecipient(initialManualRecipient);
      setDetailsErrors((current) => (current.amount ? { amount: current.amount } : {}));
      return;
    }

    if (selfProfile) {
      applySelfProfile(selfProfile);
      return;
    }

    if (contextStatus === "preview") {
      const previewProfile: ProfilePersonalInfo = {
        fullName: "Titular Impúlsate",
        documentType: "V",
        documentNumber: "20500000",
        email: "titular@impulsate.app",
        phone: "04141234567",
      };
      setSelfProfile(previewProfile);
      applySelfProfile(previewProfile);
      return;
    }

    selfProfileAbortRef.current?.abort();
    const controller = new AbortController();
    selfProfileAbortRef.current = controller;
    setIsLoadingSelfProfile(true);
    void getProfilePersonalInfo(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        setSelfProfile(profile);
        applySelfProfile(profile);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ProfileServiceError && error.type === "unauthenticated") {
          router.replace(sessionExpiredUrl);
          return;
        }
        setNavigationNotice("No pudimos cargar tus datos personales. Ingresa tus datos manualmente.");
      })
      .finally(() => {
        if (selfProfileAbortRef.current === controller) {
          selfProfileAbortRef.current = null;
          setIsLoadingSelfProfile(false);
        }
      });
  }, [applySelfProfile, contextStatus, recipientMode, router, selfProfile]);

  const applyParsedClipboard = useCallback((parsed: ParsedPaymentClipboard) => {
    selfProfileAbortRef.current?.abort();
    setIsLoadingSelfProfile(false);
    const shouldResetBase = recipientMode !== "manual";
    setSelectedContactId(null);
    setRecipientMode("manual");
    setManualRecipient((current) => {
      const base = shouldResetBase
        ? initialManualRecipient
        : { ...current, name: current.saveToDirectory ? current.name : "" };
      return {
        ...base,
        ...(parsed.bankCode ? { bankCode: parsed.bankCode } : {}),
        ...(parsed.documentType ? { documentType: parsed.documentType } : {}),
        ...(parsed.documentNumber ? { documentNumber: parsed.documentNumber } : {}),
        ...(parsed.phone ? { phone: parsed.phone } : {}),
      };
    });
    if (parsed.amount) {
      setAmount(parsed.amount);
    }
    setDetailsErrors({});
    setLineError("");
    setNavigationNotice("Datos aplicados al formulario.");
  }, [recipientMode]);

  const handlePasteData = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      setPasteOrQrMode("paste");
      return;
    }

    void navigator.clipboard.readText()
      .then((text) => {
        const parsed = parsePastedPaymentData(text, banks);
        if (parsed.bankCode || parsed.phone || parsed.documentNumber || parsed.amount) {
          applyParsedClipboard(parsed);
          return;
        }
        setPasteOrQrMode("paste");
      })
      .catch(() => {
        setPasteOrQrMode("paste");
      });
  }, [applyParsedClipboard, banks]);

  const fillRecipientFromContact = (contactId: string) => {
    const contact = directoryEntries.find((entry) => entry.id === contactId);
    if (!contact) return false;

    setManualRecipient(recipientDataFromContact(contact));
    setSelectedContactId(contactId);
    setRecipientMode("directory");
    setDetailsErrors((current) => (
      current.amount ? { amount: current.amount } : {}
    ));
    setFocusField(null);
    setLineError("");
    return true;
  };

  const selectDirectoryContact = (contactId: string) => {
    if (!fillRecipientFromContact(contactId)) return;
    setSuppressDirectoryFocusRestore(true);
    setIsDirectoryOpen(false);
  };

  const requestDeleteContact = (
    contactId: string,
    focusDestination: DirectoryFocusDestination,
  ) => {
    if (contextStatus === "preview") {
      setNavigationNotice("Los beneficiarios de ejemplo no se pueden modificar.");
      return;
    }
    if (isDeletingContact) return;
    pendingDeleteFocusRef.current = focusDestination;
    setDeleteError("");
    setContactToDeleteId(contactId);
  };

  const cancelDeleteContact = () => {
    if (isDeletingContact) return;
    pendingDeleteFocusRef.current = null;
    setDeleteError("");
    setContactToDeleteId(null);
  };

  const confirmDeleteContact = () => {
    if (contactToDelete === null || isDeletingContact || deleteRequestRef.current) {
      return;
    }

    const controller = new AbortController();
    const contactId = contactToDelete.id;
    const contactName = contactToDelete.name;
    deleteRequestRef.current = controller;
    setDeleteError("");
    setIsDeletingContact(true);

    void deleteDirectoryContact(contactId, controller.signal)
      .then(() => {
        if (controller.signal.aborted) return;
        setDirectoryEntries((current) => {
          const nextContacts = current.filter((contact) => contact.id !== contactId);
          if (nextContacts.length === 0) setDirectoryStatus("empty");
          return nextContacts;
        });
        if (selectedContactId === contactId) {
          setSelectedContactId(null);
          setRecipientMode("manual");
          setManualRecipient(initialManualRecipient);
        }
        setNavigationNotice(`Se eliminó a ${contactName} del directorio`);
        setSuppressDeleteFocusRestore(true);
        setContactToDeleteId(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (
          error instanceof MobilePaymentServiceError
          && error.type === "unauthenticated"
        ) {
          router.replace(sessionExpiredUrl);
          return;
        }
        setDeleteError(
          `No pudimos eliminar a ${contactName}. Inténtalo nuevamente o cancela para conservarlo en tu directorio.`,
        );
      })
      .finally(() => {
        if (deleteRequestRef.current === controller) {
          deleteRequestRef.current = null;
          setIsDeletingContact(false);
        }
      });
  };

  const completeDeleteDialogExit = () => {
    const focusDestination = pendingDeleteFocusRef.current;
    if (focusDestination !== null && suppressDeleteFocusRestore) {
      focusRequestIdRef.current += 1;
      setDirectoryFocusRequest({
        ...focusDestination,
        requestId: focusRequestIdRef.current,
      });
      pendingDeleteFocusRef.current = null;
    }
    setSuppressDeleteFocusRestore(false);
  };

  const completeDirectoryFocus = (requestId: number) => {
    setDirectoryFocusRequest((current) => (
      current?.requestId === requestId ? null : current
    ));
  };

  const closeDirectory = () => {
    if (isDeletingContact) return;
    cancelDeleteContact();
    setSuppressDirectoryFocusRestore(false);
    setIsDirectoryOpen(false);
  };

  const completeDirectoryExit = () => {
    if (!suppressDirectoryFocusRestore) return;

    window.requestAnimationFrame(() => {
      detailsTitleRef.current?.focus({ preventScroll: true });
      setSuppressDirectoryFocusRestore(false);
    });
  };

  const changeRecipient = () => {
    setStep("details");
    setRecipientMode("manual");
    setSelectedContactId(null);
    setManualRecipient(initialManualRecipient);
    setInitiatedPayment(null);
    setTransferResult(null);
    setLineError("");
    setDetailsErrors({});
  };

  const updateManualRecipient = (
    field: keyof ManualRecipientData,
    value: string | boolean,
  ) => {
    if (manualRecipient[field] === value) return;
    if (recipientMode === "self" && field === "bankCode" && typeof value === "string") {
      writeStoredSelfBankCode(value);
    } else if (recipientMode !== "manual") {
      setSelectedContactId(null);
      setRecipientMode("manual");
    }
    setManualRecipient((current) => ({
      ...current,
      [field]: value,
    }) as ManualRecipientData);
    setLineError("");

    if (field === "bankCode") clearDetailsError("bankCode");
    if (field === "documentNumber") clearDetailsError("documentNumber");
    if (field === "phone") clearDetailsError("phone");
    if (field === "name") clearDetailsError("name");
  };

  const updateAmount = (value: string) => {
    setAmount(value);
    clearDetailsError("amount");
  };

  const continueToReview = () => {
    if (
      (contextStatus !== "ready" && contextStatus !== "preview")
      || isInitiating
      || paymentRequestRef.current !== null
    ) {
      return;
    }

    if (!isMobilePaymentAccessAllowed(accessStatus)) {
      setLineError(
        getMobilePaymentRestrictionMessage(accessStatus)
          ?? "No puedes solicitar un Pago Móvil en este momento.",
      );
      return;
    }

    const validation = validateDetails({
      recipientMode,
      manualRecipient,
      selectedContactId,
      amount,
      availableMinorUnits,
    });
    setDetailsErrors(validation.errors);
    setFocusField(validation.firstInvalidField);
    setFocusRequest((current) => current + 1);
    setLineError("");

    if (
      validation.firstInvalidField !== null
      || validation.amountMinorUnits === null
      || resolvedRecipient === null
    ) {
      return;
    }

    if (contextStatus === "preview") {
      setNavigationNotice("Vista previa: no se enviará ninguna solicitud de pago.");
      return;
    }

    const controller = new AbortController();
    paymentRequestRef.current = controller;
    setIsInitiating(true);
    setAmount(formatAmountOnBlur(amount));

    void initiateMobilePayment(
      {
        amountMinorUnits: validation.amountMinorUnits,
        ...(paymentLineId ? { lineaId: paymentLineId } : {}),
        concept: purpose.concept,
        iconId: purpose.iconId,
        recipient: resolvedRecipient,
      },
      controller.signal,
    )
      .then((payment) => {
        if (controller.signal.aborted) return;
        setInitiatedPayment(payment);
        setTransferResult(null);
        setStep("review");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (
          error instanceof MobilePaymentServiceError
          && error.type === "unauthenticated"
        ) {
          router.replace(sessionExpiredUrl);
          return;
        }
        if (
          error instanceof MobilePaymentServiceError
          && error.accessStatus !== null
        ) {
          setAccessStatus(error.accessStatus);
          setLineError("");
          return;
        }
        setLineError(
          error instanceof MobilePaymentServiceError
            ? initiationErrorMessage(error)
            : "No pudimos preparar la solicitud. Inténtalo nuevamente.",
        );
      })
      .finally(() => {
        if (paymentRequestRef.current === controller) {
          paymentRequestRef.current = null;
          setIsInitiating(false);
        }
      });
  };

  const returnToDetails = () => {
    if (isConfirming) return;
    setInitiatedPayment(null);
    setStep("details");
  };

  const reviewRecipient = initiatedPayment?.recipient ?? null;
  const reviewBank = reviewRecipient && initiatedPayment
    ? getBank(banks, reviewRecipient.bankCode) ?? {
      code: reviewRecipient.bankCode,
      name: initiatedPayment.recipientBankName,
    }
    : undefined;

  const submitTransfer = () => {
    if (
      isConfirming
      || paymentRequestRef.current !== null
      || initiatedPayment === null
      || reviewRecipient === null
      || reviewBank === undefined
    ) {
      return;
    }

    const controller = new AbortController();
    paymentRequestRef.current = controller;
    setIsConfirming(true);
    setLineError("");

    void confirmMobilePayment(initiatedPayment.operationId, controller.signal, paymentLineId)
      .then((confirmation) => {
        if (controller.signal.aborted) return;
        const status = confirmation.isPending
          ? "processing"
          : mapTransferStatus(confirmation.status);
        const confirmedAmountMinorUnits = parseAmountToMinorUnits(
          confirmation.amountBs,
        );
        const confirmedTotalMinorUnits = parseAmountToMinorUnits(
          confirmation.totalBs,
        );
        const confirmedFeeMinorUnits = parseAmountToMinorUnits(
          confirmation.feeBs,
        );
        if (
          status === null
          || confirmedAmountMinorUnits === null
          || confirmedTotalMinorUnits === null
          || confirmedFeeMinorUnits === null
        ) {
          setNavigationNotice(
            "La operación fue recibida, pero no pudimos interpretar su estado. Vuelve al inicio antes de intentar otro pago.",
          );
          return;
        }

        setTransferResult({
          status,
          amountMinorUnits: confirmedAmountMinorUnits,
          totalMinorUnits: confirmedTotalMinorUnits,
          feeMinorUnits: confirmedFeeMinorUnits,
          feePercentage: confirmation.feePercentage,
          label: confirmation.label,
          beneficiaryName: confirmation.recipient.name,
          bankCode: confirmation.recipient.bankCode,
          bankName: confirmation.recipientBankName,
          documentType: reviewRecipient.documentType,
          documentNumber: reviewRecipient.documentNumber,
          phone: confirmation.recipient.phone,
          transactionDate: confirmation.resolvedAt,
          ...(confirmation.bankReference
            ? { bankReference: confirmation.bankReference }
            : {}),
          ...(confirmation.message ? { userMessage: confirmation.message } : {}),
        });
        setStep("result");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (
          error instanceof MobilePaymentServiceError
          && error.type === "unauthenticated"
        ) {
          router.replace(sessionExpiredUrl);
          return;
        }
        if (
          error instanceof MobilePaymentServiceError
          && error.accessStatus !== null
        ) {
          setAccessStatus(error.accessStatus);
        }
        const message = error instanceof MobilePaymentServiceError
          && (error.type === "network" || error.type === "server")
          ? "No pudimos confirmar la transferencia. Puedes reintentar sin duplicarla."
          : error instanceof MobilePaymentServiceError
            ? serviceErrorMessage(error)
            : "No pudimos confirmar la transferencia. Puedes reintentar sin duplicarla.";
        setTransferResult({
          status: "rejected",
          amountMinorUnits: parseAmountToMinorUnits(initiatedPayment.amountBs) ?? 0,
          totalMinorUnits: parseAmountToMinorUnits(initiatedPayment.totalBs) ?? 0,
          feeMinorUnits: parseAmountToMinorUnits(initiatedPayment.feeBs) ?? 0,
          feePercentage: initiatedPayment.feePercentage,
          label: initiatedPayment.label,
          beneficiaryName: reviewRecipient.name,
          bankCode: reviewBank.code,
          bankName: reviewBank.name,
          documentType: reviewRecipient.documentType,
          documentNumber: reviewRecipient.documentNumber,
          phone: reviewRecipient.phone,
          transactionDate: null,
          userMessage: message,
        });
        setLineError("");
        setStep("result");
      })
      .finally(() => {
        if (paymentRequestRef.current === controller) {
          paymentRequestRef.current = null;
          setIsConfirming(false);
        }
      });
  };

  const resetTransaction = () => {
    paymentRequestRef.current?.abort();
    paymentRequestRef.current = null;
    setStep("details");
    setRecipientMode("manual");
    setManualRecipient(initialManualRecipient);
    setSelectedContactId(null);
    setPurpose({ concept: "", iconId: null });
    setAmount("");
    setDetailsErrors({});
    setFocusField(null);
    setLineError("");
    setIsInitiating(false);
    setIsConfirming(false);
    setInitiatedPayment(null);
    setTransferResult(null);
    setPasteOrQrMode(null);
  };

  const startNewPayment = () => {
    resetTransaction();
    loadPaymentContext();
  };

  const viewInstallments = () => {
    resetTransaction();
    router.push("/installments");
  };

  const retryPaymentContext = () => {
    setContextStatus("loading");
    setDirectoryStatus("loading");
    setLineError("");
    loadPaymentContext();
  };

  const returnHome = () => {
    setNavigationNotice("");
    resetTransaction();
    router.replace("/home");
  };

  const hasManualRecipientData = Boolean(
    manualRecipient.bankCode
    || manualRecipient.documentNumber
    || manualRecipient.phone
    || manualRecipient.name.trim()
    || manualRecipient.saveToDirectory,
  );
  const hasEnteredPaymentData = hasMobilePaymentProgress({
    amount,
    concept: purpose.concept,
    hasManualRecipientData,
    recipientMode,
    selectedContactId,
    selectedIcon: purpose.iconId,
    step,
  });
  const isTransactionPending = isInitiating || isConfirming;

  const handleBottomNavigation = (destination: AppDestination) => {
    const decision = getMobilePaymentNavigationDecision({
      destination,
      hasEnteredData: hasEnteredPaymentData,
      isTransactionPending,
      step,
    });

    if (decision === "stay") return false;
    if (decision === "allow") return true;

    setPendingDestination(destination);
    return false;
  };

  const continuePayment = () => setPendingDestination(null);

  const exitPayment = () => {
    if (pendingDestination === null || isTransactionPending) return;
    const destination = appDestinationHref[pendingDestination];
    setPendingDestination(null);
    router.push(destination);
  };

  const navigateBack = () => {
    if (isInitiating || isConfirming) return;

    if (step === "review") {
      returnToDetails();
      return;
    }

    if (step === "details" && hasEnteredPaymentData) {
      setPendingDestination("home");
      return;
    }

    returnHome();
  };

  const backLabel = step === "review"
    ? "Volver a los datos del pago"
    : "Volver al inicio";

  const renderPaymentContent = () => {
    if (contextStatus === "loading") {
      return (
        <Stack
          aria-live="polite"
          role="status"
          spacing={2}
          sx={{ flex: 1, alignItems: "center", justifyContent: "center", textAlign: "center" }}
        >
          <CircularProgress aria-hidden="true" />
          <Typography color="text.secondary">Cargando Pago Móvil…</Typography>
        </Stack>
      );
    }

    if (contextStatus === "select-line") {
      return <Stack spacing={2} sx={{ p: 2 }}>
        <Typography component="h1" variant="h6">Selecciona la línea para este pago</Typography>
        {selectableLines.map((line) => <Button key={line.lineaId} onClick={() => window.location.assign(`/mobile-payment?lineaId=${encodeURIComponent(line.lineaId)}`)} type="button" variant="outlined">{line.empresa.nombre}</Button>)}
      </Stack>;
    }

    if (contextStatus === "error") {
      return (
        <Stack spacing={2} sx={{ flex: 1, alignItems: "center", justifyContent: "center", textAlign: "center" }}>
          <ErrorOutlineRounded color="error" sx={{ fontSize: 48 }} />
          <Typography component="h1" variant="h6" sx={{ color: "secondary.main", fontWeight: 700 }}>
            No pudimos cargar Pago Móvil
          </Typography>
          <Typography color="text.secondary">
            Revisa tu conexión e inténtalo nuevamente.
          </Typography>
          <Button onClick={retryPaymentContext} type="button" variant="contained">
            Reintentar
          </Button>
        </Stack>
      );
    }

    if (step === "details") {
      return (
        <RecipientDetailsStep
          accessStatus={accessStatus}
          isTcp={isTcp}
          amount={amount}
          availableLabel={availableLabel}
          banks={banks}
          concept={purpose.concept}
          contacts={directoryEntries}
          errors={detailsErrors}
          focusField={focusField}
          focusRequest={focusRequest}
          isLoadingSelfProfile={isLoadingSelfProfile}
          isQuoting={isQuoting}
          isSubmitting={isInitiating}
          isPreview={contextStatus === "preview"}
          liveQuote={liveQuote}
          manualRecipient={manualRecipient}
          quoteError={quoteError}
          onAmountChange={updateAmount}
          onChangeRecipient={changeRecipient}
          onConceptChange={(value) => {
            setPurpose((current) => ({ ...current, concept: value }));
            setLineError("");
          }}
          onContinue={continueToReview}
          onManualChange={updateManualRecipient}
          onOpenDirectory={openDirectory}
          onPasteData={handlePasteData}
          onSelectIcon={(iconId) => {
            setPurpose((current) => ({ ...current, iconId }));
            setLineError("");
          }}
          onSelectSelf={selectSelfAccount}
          recipientMode={recipientMode}
          selectedContact={selectedContact}
          selectedIcon={purpose.iconId}
          selfDisplayName={selfProfile?.fullName ?? ""}
          submitError={lineError}
        />
      );
    }

    if (step === "review" && initiatedPayment && reviewRecipient && reviewBank) {
      return (
        <ReviewStep
          amountLabel={formatBsAmount(initiatedPayment.amountBs)}
          availableLabel={formatBsAmount(initiatedPayment.availableBs)}
          bank={reviewBank}
          companyName={brand.logo.appName}
          feeLabel={`${formatBsAmount(initiatedPayment.feeBs)} (${formatPercentage(initiatedPayment.feePercentage)})`}
          financing={initiatedPayment.financing}
          iconId={initiatedPayment.iconId}
          isSubmitting={isConfirming}
          label={initiatedPayment.label}
          onBack={returnToDetails}
          onConfirm={submitTransfer}
          rateLabel={formatRateLabel(
            initiatedPayment.rateValue,
            initiatedPayment.rateSource,
          )}
          recipient={reviewRecipient}
          totalLabel={formatBsAmount(initiatedPayment.totalBs)}
          receivedLabel={tcpReceivedLabel(initiatedPayment)}
          isLaMundial={isTcp || paymentBrandId === "la-mundial"}
        />
      );
    }

    if (step === "result" && transferResult) {
      let planSummary: string | null = null;
      if (initiatedPayment) {
        if (isTcp || initiatedPayment.financing.level === 0) {
          planSummary = "Línea TCP · Corte día 14";
        } else {
          const count = initiatedPayment.financing.installmentCount;
          const firstDue = initiatedPayment.financing.installments[0]?.dueDate;
          const dueMatch = firstDue ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(firstDue) : null;
          const shortDue = dueMatch
            ? new Intl.DateTimeFormat("es-VE", { day: "numeric", month: "short", timeZone: "UTC" })
              .format(new Date(Date.UTC(Number(dueMatch[1]), Number(dueMatch[2]) - 1, Number(dueMatch[3]))))
              .replace(".", "")
            : null;
          planSummary = `${count} ${count === 1 ? "cuota" : "cuotas"}${shortDue ? ` · 1ra: ${shortDue}` : ""}`;
        }
      }
      return (
        <TransferResultView
          companyName={brand.logo.appName}
          onBackHome={returnHome}
          onNewPayment={startNewPayment}
          onViewInstallments={viewInstallments}
          planSummary={planSummary}
          result={transferResult}
          titleRef={resultTitleRef}
        />
      );
    }

    return null;
  };

  const isPaymentFlowReady = (contextStatus === "ready" || contextStatus === "preview")
    && (step === "details" || step === "review" || step === "result");
  const detailsHorizontalGutter = { xs: "20px", sm: "27px" };

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        bgcolor: isPaymentFlowReady
          ? (brandId === "default" ? "#F0EFFF" : brand.color.surfaceTint)
          : "background.default",
        pt: isPaymentFlowReady
            ? "max(1.25rem, env(safe-area-inset-top))"
            : "calc(1rem + env(safe-area-inset-top))",
        pb: isPaymentFlowReady
            ? `calc(${APP_BOTTOM_NAVIGATION_HEIGHT + 16}px + env(safe-area-inset-bottom))`
            : `calc(${APP_BOTTOM_NAVIGATION_HEIGHT + 24}px + env(safe-area-inset-bottom))`,
      }}
    >
      <Container
        disableGutters={isPaymentFlowReady}
        maxWidth="md"
        sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}
      >
        {isPaymentFlowReady ? (
          step === "result" ? null : (
            <Stack
              component="header"
              direction="row"
              sx={{
                width: "100%",
                maxWidth: 430,
                minHeight: 38,
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                mx: "auto",
                px: detailsHorizontalGutter,
              }}
            >
              <Stack direction="row" spacing="12px" sx={{ alignItems: "center", minWidth: 0 }}>
                <IconButton
                  aria-label={backLabel}
                  disabled={isInitiating || isConfirming}
                  onClick={navigateBack}
                  sx={{
                    width: 38,
                    height: 38,
                    flexShrink: 0,
                    borderRadius: "20.6px",
                    bgcolor: "common.white",
                    color: "#0B1141",
                    border: "1px solid #E2E5F2",
                    transition: "border-color 150ms ease, background-color 150ms ease, transform 150ms ease",
                    "&:hover": {
                      bgcolor: "#F8F9FF",
                      borderColor: "#B8C1DC",
                      transform: "translateX(-1px)",
                    },
                    "&:active": {
                      transform: "translateX(0)",
                    },
                  }}
                  type="button"
                >
                  <ChevronLeftRounded sx={{ fontSize: 22 }} />
                </IconButton>
                <Typography
                  component="h1"
                  id={step === "review"
                    ? "mobile-payment-review-title"
                    : "mobile-payment-details-title"}
                  ref={step === "review" ? reviewTitleRef : detailsTitleRef}
                  tabIndex={-1}
                  sx={{
                    color: "#0B1141",
                    fontSize: "clamp(15px, 4.1vw, 17.5px)",
                    fontWeight: 700,
                    letterSpacing: "-0.15px",
                    lineHeight: 1.2,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {step === "review"
                    ? "Verifica tu operación"
                    : step === "details" && recipientMode === "self"
                      ? "Usar disponible · A mi cuenta"
                      : step === "details" && recipientMode === "directory"
                        ? "Usar disponible · Pago Móvil"
                        : "Usar disponible"}
                </Typography>
              </Stack>
              {step === "details" && (
                <MobilePaymentGuide
                  autoOpen={accessStatus === "active"}
                  disabled={isInitiating}
                  isTcp={isTcp}
                />
              )}
            </Stack>
          )
        ) : (
          <Stack
            component="header"
            direction="row"
            sx={{ minHeight: step === "result" ? 44 : 48, alignItems: "center" }}
          >
            <AppBackButton
              disabled={isInitiating || isConfirming}
              label={backLabel}
              onClick={navigateBack}
            />
          </Stack>
        )}

        <Box
          component="section"
          ref={paymentContentRef}
          aria-labelledby={step === "result"
            ? "mobile-payment-result-title"
            : step === "review"
               ? "mobile-payment-review-title"
               : "mobile-payment-details-title"}
          sx={{
            width: "100%",
            maxWidth: isPaymentFlowReady ? 430 : 720,
            minHeight: isPaymentFlowReady ? "auto" : 0,
            flex: 1,
            display: "flex",
            flexDirection: "column",
            mx: "auto",
            mt: step === "result" ? "0.75rem" : isPaymentFlowReady ? "20px" : { xs: 1, sm: 2 },
            p: step === "result" || isPaymentFlowReady ? 0 : { xs: 1, sm: 2.5 },
            px: isPaymentFlowReady ? detailsHorizontalGutter : undefined,
          }}
        >
          {lineError && step !== "details" && (
            <Typography color="error" role="alert" sx={{ mb: 2, px: isPaymentFlowReady ? 2 : 0 }}>
              {lineError}
            </Typography>
          )}
          {renderPaymentContent()}
        </Box>
      </Container>

      <DirectoryDialog
        banks={banks}
        contacts={directoryEntries}
        contactToDelete={contactToDelete}
        deleteError={deleteError}
        focusRequest={directoryFocusRequest}
        isDeleting={isDeletingContact}
        onCancelDelete={cancelDeleteContact}
        onClose={closeDirectory}
        onConfirmDelete={confirmDeleteContact}
        onDeleteDialogExited={completeDeleteDialogExit}
        onExited={completeDirectoryExit}
        onFocusHandled={completeDirectoryFocus}
        onRequestDelete={requestDeleteContact}
        onRetry={retryPaymentContext}
        onSelect={selectDirectoryContact}
        open={isDirectoryOpen}
        status={directoryStatus}
        suppressFocusRestore={suppressDirectoryFocusRestore}
        suppressDeleteFocusRestore={suppressDeleteFocusRestore}
      />

      <PasteOrQrDialog
        banks={banks}
        mode={pasteOrQrMode}
        onApply={applyParsedClipboard}
        onClose={() => setPasteOrQrMode(null)}
      />

      <Dialog
        aria-describedby="mobile-payment-exit-description"
        aria-labelledby="mobile-payment-exit-title"
        fullWidth
        maxWidth="xs"
        onClose={continuePayment}
        open={pendingDestination !== null}
      >
        <DialogTitle
          id="mobile-payment-exit-title"
          sx={{ color: "secondary.main", fontWeight: 700 }}
        >
          ¿Salir del Pago Móvil?
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="mobile-payment-exit-description">
            Los datos ingresados se perderán.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1, p: 2 }}>
          <Button onClick={continuePayment} type="button" variant="outlined">
            Continuar con el pago
          </Button>
          <Button onClick={exitPayment} type="button" variant="contained">
            Salir
          </Button>
        </DialogActions>
      </Dialog>

      <AppBottomNavigation
        activeItem="mobile-payment"
        disabled={isTransactionPending}
        onNavigate={handleBottomNavigation}
      />

      <Snackbar
        autoHideDuration={2800}
        message={(
          <Box component="span" aria-live="polite" role="status">
            {navigationNotice}
          </Box>
        )}
        onClose={() => setNavigationNotice("")}
        open={Boolean(navigationNotice)}
        sx={{
          bottom: `calc(${APP_BOTTOM_NAVIGATION_HEIGHT + 16}px + env(safe-area-inset-bottom)) !important`,
        }}
      />
    </Box>
  );
}
