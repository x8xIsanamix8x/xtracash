"use client";

import Image from "next/image";

import { CompanyLogo } from "@/components/CompanyLogo";
import { useBrandTheme } from "@/theme/BrandThemeProvider";

type BrandLogoProps = Readonly<{
  priority?: boolean;
  size?: number;
  decorative?: boolean;
  variant?: "isotipo" | "full";
}>;

export function BrandLogo({
  priority = false,
  size,
  decorative = true,
  variant = "isotipo",
}: BrandLogoProps) {
  const { brand, company } = useBrandTheme();
  const asset = variant === "full" && brand.logo.full ? brand.logo.full : brand.logo;

  // IMOV-664: una empresa personalizada muestra su logo, o sus iniciales si no cargó uno,
  // en lugar del logo de la marca base.
  if (company) {
    return (
      <CompanyLogo
        company={company}
        decorative={decorative}
        fallbackColor={brand.color.primary}
        priority={priority}
        size={size ?? Math.max(asset.width, asset.height)}
      />
    );
  }

  const width = size ?? asset.width;
  const height = size
    ? Math.round((size / asset.width) * asset.height)
    : asset.height;

  return (
    <Image
      alt={decorative ? "" : brand.logo.alt}
      aria-hidden={decorative ? "true" : undefined}
      height={height}
      priority={priority}
      src={asset.src}
      style={{ objectFit: "contain" }}
      width={width}
    />
  );
}
