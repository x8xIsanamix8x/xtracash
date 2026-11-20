"use client";

import { useRef, useState } from "react";
import { Alert, Button, Stack } from "@mui/material";
import FileDownloadOutlined from "@mui/icons-material/FileDownloadOutlined";

import { fetchTermsPdf } from "@/features/terms/services/terms";
import { themeTokens } from "@/theme/tokens";

export const PDF_DOWNLOAD_ERROR = "No pudimos descargar el PDF. Inténtalo de nuevo.";

/**
 * "Descargar PDF" de los términos vigentes (core spec 020, D-17 y D-18). El PDF lo arma Core; aquí solo se baja y se
 * guarda con su nombre. Si falla, avisa sin cerrar nada.
 */
export function DownloadTermsPdf({ fullWidth = false }: Readonly<{ fullWidth?: boolean }>) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const busyRef = useRef(false);

  const download = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const { blob, fileName } = await fetchTermsPdf(new AbortController().signal);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFailed(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Stack spacing={1} sx={{ width: fullWidth ? "100%" : "auto" }}>
      <Button
        disabled={busy}
        fullWidth={fullWidth}
        onClick={() => void download()}
        startIcon={<FileDownloadOutlined />}
        type="button"
        variant="outlined"
        sx={{ color: themeTokens.color.preLoginPrimary, borderColor: themeTokens.color.preLoginPrimary, fontWeight: 700, textTransform: "none" }}
      >
        {busy ? "Descargando…" : "Descargar PDF"}
      </Button>
      {failed ? <Alert severity="error" role="alert">{PDF_DOWNLOAD_ERROR}</Alert> : null}
    </Stack>
  );
}
