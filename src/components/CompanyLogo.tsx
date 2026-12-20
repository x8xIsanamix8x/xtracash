"use client";

import { useState } from "react";
import { Box } from "@mui/material";

import { companyLogoPath, type ActiveCompanyBranding } from "@/features/branding/contract";
import { readableTextOn } from "@/theme/companyPalette";

type CompanyLogoProps = Readonly<{
  company: ActiveCompanyBranding;
  size: number;
  /** Color de respaldo para las iniciales cuando la empresa no envía uno propio. */
  fallbackColor: string;
  decorative?: boolean;
  priority?: boolean;
}>;

/**
 * Logo propio de la empresa servido por el BFF (`/api/branding/{id}/logo`). Usa `<img>` y no
 * `next/image`: el optimizador pediría la imagen sin las cookies de sesión. Si la empresa no tiene
 * logo o no carga, muestra sus iniciales sobre su color.
 */
export function CompanyLogo({
  company,
  size,
  fallbackColor,
  decorative = true,
  priority = false,
}: CompanyLogoProps) {
  const [failedId, setFailedId] = useState<string | null>(null);
  const showLogo = company.hasLogo && failedId !== company.empresaId;

  if (showLogo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- imagen autenticada vía BFF; ver comentario del componente.
      <img
        alt={decorative ? "" : `Logo de ${company.name}`}
        aria-hidden={decorative ? "true" : undefined}
        data-company-logo={company.empresaId}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
        height={size}
        loading={priority ? "eager" : "lazy"}
        onError={() => setFailedId(company.empresaId)}
        src={companyLogoPath(company.empresaId)}
        style={{ width: size, height: size, objectFit: "contain", display: "block" }}
        width={size}
      />
    );
  }

  const background = company.color ?? fallbackColor;
  return (
    <Box
      aria-hidden={decorative ? "true" : undefined}
      aria-label={decorative ? undefined : company.name}
      data-company-initials={company.empresaId}
      role={decorative ? undefined : "img"}
      sx={{
        width: size,
        height: size,
        borderRadius: `${Math.round(size * 0.28)}px`,
        bgcolor: background,
        color: readableTextOn(background),
        display: "grid",
        placeItems: "center",
        fontSize: Math.max(9, Math.round(size * 0.42)),
        fontWeight: 700,
        lineHeight: 1,
        letterSpacing: 0,
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      {company.initials}
    </Box>
  );
}
