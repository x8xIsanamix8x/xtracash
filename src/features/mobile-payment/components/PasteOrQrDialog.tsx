"use client";

import { useEffect, useRef, useState } from "react";
import { CloseRounded, ContentPasteRounded, QrCodeScannerRounded } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";

import { parsePastedPaymentData, type ParsedPaymentClipboard } from "../parsePastedPaymentData";
import type { Bank } from "../types";

type PasteOrQrDialogProps = Readonly<{
  mode: "paste" | "qr" | null;
  banks: readonly Bank[];
  onClose: () => void;
  onApply: (parsed: ParsedPaymentClipboard) => void;
}>;

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
};

export function PasteOrQrDialog({
  mode,
  banks,
  onClose,
  onApply,
}: PasteOrQrDialogProps) {
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (mode !== "qr") return;

    let stopped = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const startCamera = async () => {
      const DetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
      }).BarcodeDetector;

      if (!navigator.mediaDevices?.getUserMedia || !DetectorCtor) {
        setCameraError("Tu navegador no permite escaneo directo por cámara; puedes pegar el texto del QR abajo.");
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setIsCameraActive(true);
        setCameraError("");

        const detector = new DetectorCtor({ formats: ["qr_code"] });
        const scan = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const detected = codes.find((code) => typeof code.rawValue === "string" && code.rawValue.trim())?.rawValue;
            if (detected) {
              const parsed = parsePastedPaymentData(detected, banks);
              if (parsed.bankCode || parsed.phone || parsed.documentNumber) {
                onApply(parsed);
                onClose();
                return;
              }
              setRawText(detected);
              setError("Leímos el QR, pero no reconocimos datos de Pago Móvil. Verifica el texto abajo.");
              return;
            }
          } catch {
            // Keep scanning on transient frame errors.
          }
          rafId = window.requestAnimationFrame(() => { void scan(); });
        };
        rafId = window.requestAnimationFrame(() => { void scan(); });
      } catch {
        setCameraError("No pudimos acceder a la cámara. Puedes pegar los datos del QR manualmente abajo.");
      }
    };

    void startCamera();

    return () => {
      stopped = true;
      setIsCameraActive(false);
      if (rafId) window.cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [banks, mode, onApply, onClose]);

  const handleClose = () => {
    setRawText("");
    setError("");
    setCameraError("");
    onClose();
  };

  const handleApply = () => {
    const parsed = parsePastedPaymentData(rawText, banks);
    if (!parsed.bankCode && !parsed.phone && !parsed.documentNumber && !parsed.amount) {
      setError("No detectamos banco, cédula ni teléfono venezolano. Ejemplo: 0134 0414-011-6525 V-20.500.000");
      return;
    }
    onApply(parsed);
    handleClose();
  };

  const isQr = mode === "qr";

  return (
    <Dialog
      fullWidth
      maxWidth="xs"
      onClose={handleClose}
      open={mode !== null}
      slotProps={{ paper: { sx: { borderRadius: "20px", p: 0.5 } } }}
    >
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1.5 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          {isQr ? <QrCodeScannerRounded color="primary" /> : <ContentPasteRounded color="primary" />}
          <Typography component="span" sx={{ fontWeight: 700, fontSize: "1.05rem", color: "#0B1141" }}>
            {isQr ? "Escanear QR" : "Pegar datos de Pago Móvil"}
          </Typography>
        </Stack>
        <IconButton aria-label="Cerrar" onClick={handleClose} size="small">
          <CloseRounded />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ pt: 0.5 }}>
          {isQr && (
            <Box
              sx={{
                position: "relative",
                width: "100%",
                aspectRatio: "4 / 3",
                borderRadius: "16px",
                overflow: "hidden",
                bgcolor: "#0B1141",
                display: isCameraActive ? "block" : "none",
              }}
            >
              <video
                muted
                playsInline
                ref={videoRef}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </Box>
          )}
          {isQr && cameraError && (
            <Alert severity="info" sx={{ borderRadius: "12px", fontSize: "0.8125rem" }}>
              {cameraError}
            </Alert>
          )}
          <Typography sx={{ color: "#64748B", fontSize: "0.8125rem" }}>
            {isQr
              ? "Apunta la cámara al QR de Pago Móvil o pega el contenido aquí:"
              : "Pega el mensaje con los datos del beneficiario (banco, cédula y teléfono) para completar el formulario automáticamente."}
          </Typography>
          <TextField
            autoFocus={!isQr}
            fullWidth
            multiline
            minRows={3}
            onChange={(event) => {
              setRawText(event.target.value);
              setError("");
            }}
            placeholder={"Ej.\n0134 Banesco\nV-20.500.000\n0414-011-6525"}
            value={rawText}
          />
          {error && (
            <Alert severity="warning" sx={{ borderRadius: "12px", fontSize: "0.8125rem" }}>
              {error}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} sx={{ textTransform: "none", fontWeight: 600 }} type="button">
          Cancelar
        </Button>
        <Button
          disabled={!rawText.trim()}
          onClick={handleApply}
          sx={{ borderRadius: "999px", px: 2.5, textTransform: "none", fontWeight: 700 }}
          type="button"
          variant="contained"
        >
          Aplicar datos
        </Button>
      </DialogActions>
    </Dialog>
  );
}
