"use client";

import Image from "next/image";

import { useBrandTheme } from "@/theme/BrandThemeProvider";

type BrandLogoProps = Readonly<{
  priority?: boolean;
  size?: number;
  decorative?: boolean;
}>;

export function BrandLogo({
  priority = false,
  size,
  decorative = true,
}: BrandLogoProps) {
  const { brand } = useBrandTheme();
  const width = size ?? brand.logo.width;
  const height = size
    ? Math.round((size / brand.logo.width) * brand.logo.height)
    : brand.logo.height;

  return (
    <Image
      alt={decorative ? "" : brand.logo.alt}
      aria-hidden={decorative ? "true" : undefined}
      height={height}
      priority={priority}
      src={brand.logo.src}
      style={{ objectFit: "contain" }}
      width={width}
    />
  );
}
