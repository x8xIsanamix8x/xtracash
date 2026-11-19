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
import { isProtectedRoute } from "@/features/auth/session/routes";
import { sessionExpiredUrl, signInRequiredUrl } from "@/lib/accessNotificationNavigation";

import {
  acceptTerms,
  fetchCurrentTerms,
  fetchTermsPending,
  TermsServiceError,
  type CurrentTerms,
} from "./services/terms";
import { observeTermsPending } from "./termsFetchObserver";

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
 */
export function TermsGate() {
  const pathname = usePathname();
  const router = useRouter();
  const protectedRoute = isProtectedRoute(pathname);

  const [open, setOpen] = useState(false);
  const [terms, setTerms] = useState<CurrentTerms | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Si alguna operación quedó bloqueada (428), al aceptar se recarga la pantalla para traer sus datos.
  const blockedRef = useRef(false);
  const protectedRef = useRef(protectedRoute);
  useEffect(() => {
    protectedRef.current = protectedRoute;
  }, [protectedRoute]);

  useEffect(() => observeTermsPending(window, () => {
    if (!protectedRef.current) return;
    blockedRef.current = true;
    setOpen(true);
  }), []);

  useEffect(() => {
    if (!protectedRoute) return;
    let controller: AbortController | null = null;

    const check = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        if (await fetchTermsPending(current.signal)) setOpen(true);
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
  }, [pathname, protectedRoute]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetchCurrentTerms(controller.signal)
      .then((current) => {
        setTerms(current);
        setPhase("ready");
      })
      .catch((loadError: unknown) => {
        if (isAbort(loadError)) return;
        if (isUnauthenticated(loadError)) {
          router.replace(sessionExpiredUrl);
          return;
        }
        setPhase("loadError");
      });
    return () => controller.abort();
  }, [open, loadAttempt, router]);

  const reload = useCallback(() => {
    setPhase("loading");
    setTerms(null);
    setLoadAttempt((attempt) => attempt + 1);
  }, []);

  const accept = async () => {
    if (!terms) return;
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
    if (blockedRef.current) {
      window.location.reload();
      return;
    }
    setOpen(false);
    setTerms(null);
    setNotice("");
    setPhase("loading");
  };

  const reject = async () => {
    const previous = phase;
    setPhase("signingOut");
    setError("");
    try {
      await signOut(new AbortController().signal);
      router.replace(signInRequiredUrl);
    } catch {
      setError(messages.signOutError);
      setPhase(previous);
    }
  };

  if (!open || !protectedRoute) return null;

  const busy = phase === "accepting" || phase === "signingOut" || phase === "loading";

  return (
    <Dialog
      open
      onClose={() => undefined}
      fullWidth
      maxWidth="sm"
      aria-labelledby="terms-gate-title"
      aria-describedby="terms-gate-description"
      slotProps={{ backdrop: { sx: { bgcolor: "rgba(2,0,77,.72)" } } }}
    >
      <DialogTitle id="terms-gate-title" sx={{ color: "#08065C", fontWeight: 800 }}>
        Actualizamos nuestros términos y condiciones
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography id="terms-gate-description">
            Para continuar usando Impúlsate Móvil, revisa y acepta la versión vigente.
          </Typography>
          {notice && <Alert severity="info">{notice}</Alert>}
          {phase === "loading" && (
            <Stack direction="row" spacing={1.5} role="status" sx={{ alignItems: "center" }}>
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
          {terms && phase !== "loading" && (
            <>
              <Typography variant="caption" color="text.secondary">Versión {terms.version}</Typography>
              <Box
                role="document"
                aria-label="Texto completo de términos"
                tabIndex={0}
                sx={{
                  maxHeight: "42dvh",
                  overflowY: "auto",
                  p: 2,
                  border: "1px solid #ddd",
                  borderRadius: 2,
                  bgcolor: "#f8f8ff",
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                }}
              >
                {terms.text}
              </Box>
            </>
          )}
          {error && <Alert severity="error" role="alert">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2, display: "grid", gap: 1 }}>
        <Button
          variant="contained"
          disabled={busy || !terms || phase === "loadError"}
          onClick={() => void accept()}
          startIcon={phase === "accepting" ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          Aceptar y continuar
        </Button>
        <Button disabled={phase === "accepting" || phase === "signingOut"} onClick={() => void reject()}>
          No aceptar y cerrar sesión
        </Button>
      </DialogActions>
    </Dialog>
  );
}
