"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";

import { signOut } from "@/features/auth/session/services/session";
import { useBrandTheme } from "@/theme/BrandThemeProvider";
import { themeTokens } from "@/theme/tokens";
import { isProtectedRoute } from "@/features/auth/session/routes";
import { sessionExpiredUrl, termsRejectedUrl } from "@/lib/accessNotificationNavigation";
import { DownloadTermsPdf } from "@/features/terms/DownloadTermsPdf";

import {
  acceptTerms,
  fetchCurrentTerms,
  fetchTermsPending,
  TermsServiceError,
  type CurrentTerms,
} from "./services/terms";
import { observeTermsPending } from "./termsFetchObserver";
import { isTermsHeading, termsLines } from "./termsText";

type Phase = "loading" | "ready" | "loadError" | "accepting" | "signingOut";

const messages = {
  loadError: "No pudimos cargar los términos. Revisa tu conexión e inténtalo de nuevo.",
  acceptError: "No pudimos registrar tu aceptación. Inténtalo de nuevo.",
  signOutError: "No pudimos cerrar tu sesión. Inténtalo de nuevo.",
  outdated: "Se publicó una versión más reciente. Revísala antes de aceptar.",
} as const;

const isAbort = (error: unknown) => error instanceof Error && error.name === "AbortError";
const isUnauthenticated = (error: unknown) =>
  error instanceof TermsServiceError && error.type === "unauthenticated";

/**
 * Aviso de términos pendientes (spec 020 de Core). Se abre si Core dice que el cliente tiene términos
 * pendientes, o cuando un BFF responde 428 en cualquier operación. No se puede cerrar: o acepta la
 * versión vigente, o cierra la sesión.
 *
 * Solo existe en las rutas protegidas: al salir de ellas (cerrar sesión, sesión vencida) se desmonta y
 * nada de su estado pasa a la siguiente sesión de la misma pestaña.
 */
export function TermsGate() {
  const pathname = usePathname();
  return isProtectedRoute(pathname) ? <ProtectedTermsGate pathname={pathname} /> : null;
}

const keepsPhase = (phase: Phase) => phase === "signingOut" || phase === "accepting";

function ProtectedTermsGate({ pathname }: Readonly<{ pathname: string }>) {
  const router = useRouter();
  const { resetBrand } = useBrandTheme();

  const [open, setOpen] = useState(false);
  const [terms, setTerms] = useState<CurrentTerms | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Si alguna operación quedó bloqueada (428), al aceptar se recarga la pantalla para traer sus datos.
  const blockedRef = useRef(false);
  const termsRef = useRef<CurrentTerms | null>(null);
  // Cambia al aceptar: una consulta de estado lanzada antes no debe volver a abrir el aviso.
  const acceptedRef = useRef(0);

  useEffect(() => observeTermsPending(window, () => {
    blockedRef.current = true;
    setOpen(true);
  }), []);

  useEffect(() => {
    let controller: AbortController | null = null;

    const check = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      const accepted = acceptedRef.current;
      try {
        const pending = await fetchTermsPending(current.signal);
        if (pending && accepted === acceptedRef.current) setOpen(true);
      } catch {
        // Sin respuesta clara no se bloquea: Core igual responde 428 en la siguiente operación.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check();
    };

    void check();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetchCurrentTerms(controller.signal)
      .then((current) => {
        termsRef.current = current;
        setTerms(current);
        setPhase((phase) => (keepsPhase(phase) ? phase : "ready"));
      })
      .catch((loadError: unknown) => {
        if (isAbort(loadError)) return;
        if (isUnauthenticated(loadError)) {
          router.replace(sessionExpiredUrl);
          return;
        }
        setPhase((phase) => (keepsPhase(phase) ? phase : "loadError"));
      });
    return () => controller.abort();
  }, [open, loadAttempt, router]);

  const reload = useCallback(() => {
    termsRef.current = null;
    setPhase("loading");
    setTerms(null);
    setLoadAttempt((attempt) => attempt + 1);
  }, []);

  const accept = async () => {
    if (!terms || keepsPhase(phase)) return;
    setPhase("accepting");
    setError("");
    try {
      await acceptTerms(terms.versionId, new AbortController().signal);
    } catch (acceptError) {
      if (isUnauthenticated(acceptError)) {
        router.replace(sessionExpiredUrl);
        return;
      }
      if (acceptError instanceof TermsServiceError && acceptError.type === "version_outdated") {
        setNotice(messages.outdated);
        reload();
        return;
      }
      setError(messages.acceptError);
      setPhase("ready");
      return;
    }
    acceptedRef.current += 1;
    if (blockedRef.current) {
      window.location.reload();
      return;
    }
    termsRef.current = null;
    setOpen(false);
    setTerms(null);
    setNotice("");
    setPhase("loading");
  };

  const reject = async () => {
    if (keepsPhase(phase)) return;
    setPhase("signingOut");
    setError("");
    try {
      await signOut(new AbortController().signal);
      resetBrand();
      router.replace(termsRejectedUrl);
    } catch {
      setError(messages.signOutError);
      setPhase(termsRef.current ? "ready" : "loadError");
    }
  };

  if (!open) return null;

  const busy = phase === "accepting" || phase === "signingOut" || phase === "loading";

  return (
    <Dialog
      open
      onClose={() => undefined}
      fullWidth
      maxWidth="sm"
      aria-labelledby="terms-gate-title"
      aria-describedby="terms-gate-description"
      slotProps={{
        backdrop: { sx: { bgcolor: "rgba(2,0,77,.72)" } },
        paper: { sx: { m: 2, width: "calc(100% - 32px)", maxHeight: "calc(100dvh - 32px)", borderRadius: "20px" } },
      }}
    >
      <DialogTitle
        id="terms-gate-title"
        sx={{ color: themeTokens.color.brandDeep, fontWeight: 800, fontSize: { xs: "1.25rem", sm: "1.5rem" }, lineHeight: 1.25, px: 3, pt: 3, pb: 1 }}
      >
        Actualizamos nuestros términos y condiciones
      </DialogTitle>
      <DialogContent sx={{ px: 3, pb: 1 }}>
        <Stack spacing={2}>
          <Typography id="terms-gate-description" sx={{ color: themeTokens.color.textSecondary }}>
            Para continuar usando Impúlsate Móvil, revisa y acepta la versión vigente.
          </Typography>
          {notice && <Alert severity="info">{notice}</Alert>}
          {phase === "loading" && (
            <Stack direction="row" spacing={1.5} role="status" sx={{ alignItems: "center", py: 2 }}>
              <CircularProgress size={20} />
              <Typography>Cargando los términos…</Typography>
            </Stack>
          )}
          {phase === "loadError" && (
            <Alert
              severity="error"
              role="alert"
              action={<Button color="inherit" size="small" onClick={reload}>Reintentar</Button>}
            >
              {messages.loadError}
            </Alert>
          )}
          {terms && phase !== "loading" && <TermsText version={terms.version} text={terms.text} />}
          {error && <Alert severity="error" role="alert">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pt: 1.5, pb: 3, flexDirection: "column", gap: 1, "& > :not(style) ~ :not(style)": { ml: 0 } }}>
        <Button
          fullWidth
          size="large"
          variant="contained"
          disabled={busy || !terms || phase === "loadError"}
          onClick={() => void accept()}
          startIcon={phase === "accepting" ? <CircularProgress size={16} color="inherit" /> : undefined}
          sx={{ minHeight: 48, borderRadius: "14px", fontWeight: 700 }}
        >
          Aceptar y continuar
        </Button>
        <Button
          fullWidth
          disabled={phase === "accepting" || phase === "signingOut"}
          onClick={() => void reject()}
          sx={{ minHeight: 44, borderRadius: "14px" }}
        >
          No aceptar y cerrar sesión
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * El texto completo dentro de un recuadro que se desplaza solo por dentro: el borde redondeado lo recorta el
 * contenedor, así la barra no se sale de las esquinas. Un degradado al pie avisa que hay más texto.
 */
function TermsText({ version, text }: Readonly<{ version: string; text: string }>) {
  const [atEnd, setAtEnd] = useState(false);
  const onScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const box = event.currentTarget;
    setAtEnd(box.scrollTop + box.clientHeight >= box.scrollHeight - 8);
  };
  const lines = termsLines(text);

  return (
    <Stack spacing={1}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
        <Typography variant="caption" sx={{ color: themeTokens.color.textSecondary, fontWeight: 700, letterSpacing: ".02em" }}>
          Versión {version}
        </Typography>
        <DownloadTermsPdf />
      </Stack>
      <Box sx={{ position: "relative", border: "1px solid #E4E7EC", borderRadius: "14px", overflow: "hidden", bgcolor: "#F8F9FC" }}>
        <Box
          role="document"
          aria-label="Texto completo de términos"
          tabIndex={0}
          onScroll={onScroll}
          sx={{
            maxHeight: { xs: "46dvh", sm: "50dvh" },
            overflowY: "auto",
            px: 2,
            py: 1.75,
            scrollbarWidth: "thin",
            scrollbarColor: "#B9BED0 transparent",
            "&:focus-visible": { outline: `2px solid ${themeTokens.color.focus}`, outlineOffset: -2 },
          }}
        >
          {lines.map((line, index) => line.trim() === ""
            ? <Box key={index} aria-hidden sx={{ height: 10 }} />
            : (
              <Typography
                key={index}
                component="p"
                sx={isTermsHeading(line)
                  ? { fontSize: ".875rem", fontWeight: 800, color: themeTokens.color.brandDeep, lineHeight: 1.45, mt: index === 0 ? 0 : 0.5 }
                  : { fontSize: ".875rem", color: themeTokens.color.text, lineHeight: 1.6, overflowWrap: "anywhere" }}
              >
                {line}
              </Typography>
            ))}
        </Box>
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            insetInline: 0,
            bottom: 0,
            height: 40,
            pointerEvents: "none",
            background: "linear-gradient(to bottom, rgba(248,249,252,0), #F8F9FC)",
            opacity: atEnd ? 0 : 1,
            transition: "opacity .2s",
          }}
        />
      </Box>
    </Stack>
  );
}
