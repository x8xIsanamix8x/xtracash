"use client";

import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Stack, Typography } from "@mui/material";

import { DownloadTermsPdf } from "@/features/terms/DownloadTermsPdf";
import { fetchPublicTerms } from "@/features/terms/services/terms";
import { themeTokens } from "@/theme/tokens";

import { TermsAndConditionsContent } from "./TermsAndConditionsContent";

type State =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; version: string; text: string }>
  | Readonly<{ status: "error" }>;

/**
 * Los términos vigentes que entrega Core (spec 020, D-09): el mismo texto para todo Impúlsate Móvil y la versión que
 * queda en la constancia del alta. Si no cargan, se pide reintentar: nunca se muestra un texto viejo guardado en la app.
 */
export function RemoteTermsAndConditions() {
  // El diálogo se describe con este id en cualquier estado: cargando, error o el texto.
  return (
    <Box id="registration-terms-description">
      <RemoteTermsBody />
    </Box>
  );
}

function RemoteTermsBody() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicTerms(controller.signal)
      .then((terms) => setState({ status: "ready", version: terms.version, text: terms.text }))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setState({ status: "error" });
      });
    return () => controller.abort();
  }, [attempt]);

  if (state.status === "loading") {
    return (
      <Stack direction="row" spacing={1.5} role="status" sx={{ alignItems: "center", py: 3, justifyContent: "center" }}>
        <CircularProgress size={20} />
        <Typography sx={{ color: themeTokens.color.preLoginNavy }}>Cargando los términos…</Typography>
      </Stack>
    );
  }

  if (state.status === "error") {
    return (
      <Alert
        severity="error"
        role="alert"
        action={(
          <Button
            color="inherit"
            size="small"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            Reintentar
          </Button>
        )}
      >
        No pudimos cargar los términos. Revisa tu conexión e inténtalo de nuevo.
      </Alert>
    );
  }

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1.5, flexWrap: "wrap" }}>
        <Typography
          variant="caption"
          sx={{ color: themeTokens.color.textSecondary, fontWeight: 700 }}
        >
          Versión {state.version}
        </Typography>
        <DownloadTermsPdf />
      </Stack>
      <TermsAndConditionsContent text={state.text} />
    </Box>
  );
}
