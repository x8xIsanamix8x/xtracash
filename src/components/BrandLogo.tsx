"use client";

import Image from "next/image";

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
  const { brand } = useBrandTheme();
  const asset = variant === "full" && brand.logo.full ? brand.logo.full : brand.logo;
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
