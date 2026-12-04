"use client";

import type { ReactNode } from "react";
import { Box, Container } from "@mui/material";

import {
  APP_BOTTOM_NAVIGATION_HEIGHT,
  MARKETPLACE_BOTTOM_NAVIGATION_HEIGHT,
  AppBottomNavigation,
} from "@/components/AppBottomNavigation";
import { useBrandTheme } from "@/theme/BrandThemeProvider";

const bottomSpace = (variant: "standard" | "marketplace") => `calc(${(variant === "marketplace" ? MARKETPLACE_BOTTOM_NAVIGATION_HEIGHT : APP_BOTTOM_NAVIGATION_HEIGHT) + 24}px + env(safe-area-inset-bottom))`;
const standardBottomSpace = bottomSpace("standard");

/**
 * Panel blanco que baja hasta la barra de navegación (Figma 13): ocupa el alto que sobra,
 * se come el margen inferior de la pantalla y guarda ese espacio por dentro.
 * El padre debe ser una columna flex (`panelSlotSx`).
 */
export const panelToBottomSx = {
  flex: 1,
  mb: `calc(-1 * ${standardBottomSpace})`,
  pb: standardBottomSpace,
  borderBottomLeftRadius: 0,
  borderBottomRightRadius: 0,
} as const;

/** Hueco donde va el panel: columna flex que llena el alto disponible. */
export const panelSlotSx = { flex: 1, display: "flex", flexDirection: "column" } as const;

/** Marco de las pantallas de Cuotas: mismo fondo y márgenes que el Home. */
export function InstallmentsScreen({ children, variant = "standard" }: Readonly<{ children: ReactNode; variant?: "standard" | "marketplace" }>) {
  const { brand } = useBrandTheme();
  const reservedBottomSpace = bottomSpace(variant);
  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        bgcolor: brand.color.surfaceTint,
        pt: "calc(16px + env(safe-area-inset-top))",
        pb: reservedBottomSpace,
      }}
    >
      <Container maxWidth="sm" sx={{ ...panelSlotSx, px: { xs: 2, sm: 3 } }}>
        {children}
      </Container>
      <AppBottomNavigation activeItem="installments" variant={variant} />
    </Box>
  );
}
