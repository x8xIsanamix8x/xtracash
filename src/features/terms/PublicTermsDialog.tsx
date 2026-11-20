"use client";

import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";

import { RemoteTermsAndConditions } from "@/features/auth/registration/components/RemoteTermsAndConditions";
import { themeTokens } from "@/theme/tokens";

/**
 * Los términos vigentes del backend para leerlos y descargarlos en PDF desde cualquier pantalla (core spec 020, D-18):
 * el mismo contenido del registro y la activación.
 */
export function PublicTermsDialog({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  return (
    <Dialog
      aria-labelledby="public-terms-title"
      fullWidth
      maxWidth="md"
      onClose={onClose}
      open={open}
      scroll="paper"
      slotProps={{ paper: { sx: { borderRadius: 3, m: 2, maxHeight: "calc(100dvh - 32px)" } } }}
    >
      <DialogTitle id="public-terms-title" sx={{ color: themeTokens.color.preLoginNavy, fontWeight: 800 }}>
        Términos y condiciones
      </DialogTitle>
      <DialogContent dividers sx={{ bgcolor: "#F8F8FD", px: { xs: 2, sm: 3 }, py: 2.5 }}>
        {open ? <RemoteTermsAndConditions /> : null}
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.5 }}>
        <Button onClick={onClose} type="button" sx={{ color: themeTokens.color.preLoginPrimary, fontWeight: 750, textTransform: "none" }}>
          Cerrar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
