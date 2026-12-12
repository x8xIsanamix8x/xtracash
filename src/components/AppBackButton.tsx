"use client";

import Link from "next/link";
import { ChevronLeftRounded } from "@mui/icons-material";
import { IconButton } from "@mui/material";

import { useBrandTheme } from "@/theme/BrandThemeProvider";

/** Mismo tamaño en todas las pestañas (y área táctil de 44 px). */
export const APP_BACK_BUTTON_SIZE = 44;

type AppBackButtonProps = Readonly<{
  label: string;
  disabled?: boolean;
}> & (
  | Readonly<{ href: string; onClick?: never }>
  | Readonly<{ onClick: () => void; href?: never }>
);

/** Volver de las pestañas: cuadro de acento, siempre a la izquierda de la cabecera. */
export function AppBackButton({ label, disabled = false, href, onClick }: AppBackButtonProps) {
  const { brand } = useBrandTheme();
  const backButtonSx = {
    width: APP_BACK_BUTTON_SIZE,
    height: APP_BACK_BUTTON_SIZE,
    flexShrink: 0,
    borderRadius: "12px",
    bgcolor: brand.color.accent,
    color: brand.color.onPrimary ?? brand.color.onDark,
    "&:hover, &:active": { bgcolor: brand.color.accent },
    "&.Mui-disabled": { bgcolor: brand.color.accent, color: brand.color.onPrimary ?? brand.color.onDark, opacity: 0.5 },
    "&:focus-visible": {
      outline: `3px solid ${brand.color.navy}`,
      outlineOffset: 2,
    },
  } as const;

  if (href) {
    return (
      <IconButton aria-label={label} component={Link} href={href} sx={backButtonSx}>
        <ChevronLeftRounded />
      </IconButton>
    );
  }

  return (
    <IconButton aria-label={label} disabled={disabled} onClick={onClick} sx={backButtonSx} type="button">
      <ChevronLeftRounded />
    </IconButton>
  );
}
