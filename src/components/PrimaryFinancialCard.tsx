"use client";

import type { ReactNode } from "react";
import { Card, CardContent } from "@mui/material";
import { alpha } from "@mui/material/styles";

import { useBrandTheme } from "@/theme/BrandThemeProvider";

type PrimaryFinancialCardProps = Readonly<{
  children: ReactNode;
  labelledBy?: string;
}>;

export function PrimaryFinancialCard({
  children,
  labelledBy,
}: PrimaryFinancialCardProps) {
  const { brand } = useBrandTheme();

  return (
    <Card
      aria-labelledby={labelledBy}
      component="section"
      elevation={0}
      sx={{
        borderRadius: `${brand.radius.balance}px`,
        bgcolor: brand.color.availableCard,
        color: brand.color.white,
        boxShadow: `0 12px 32px ${alpha(brand.color.navy, 0.12)}`,
      }}
    >
      <CardContent
        sx={{
          p: { xs: 2.5, sm: 3 },
          "&:last-child": { pb: { xs: 2.5, sm: 3 } },
        }}
      >
        {children}
      </CardContent>
    </Card>
  );
}
