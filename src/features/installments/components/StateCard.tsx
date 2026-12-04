"use client";

import type { ReactNode } from "react";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";

import { useBrandTheme } from "@/theme/BrandThemeProvider";

export function getPillButtonSx(primaryColor: string, hoverColor = primaryColor) {
  return {
    minHeight: 48,
    px: 3,
    borderRadius: 99,
    bgcolor: primaryColor,
    fontWeight: 600,
    "&:hover, &:active": { bgcolor: hoverColor },
  } as const;
}

/** Tarjeta de estado de Cuotas: vacío, error o no encontrado. */
export function StateCard({
  icon,
  title,
  description,
  action,
}: Readonly<{
  icon: ReactNode;
  title: string;
  description: string;
  action: ReactNode;
}>) {
  const { brand } = useBrandTheme();

  return (
    <Card
      role="status"
      variant="outlined"
      sx={{
        borderColor: brand.color.lavender,
        borderRadius: `${brand.radius.card}px`,
        bgcolor: brand.color.white,
        boxShadow: "none",
      }}
    >
      <CardContent sx={{ p: 3, "&:last-child": { pb: 3 } }}>
        <Stack spacing={1.5} sx={{ alignItems: "center", textAlign: "center" }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 72,
              height: 72,
              display: "grid",
              placeItems: "center",
              borderRadius: "50%",
              bgcolor: brand.color.surfaceTint,
              color: brand.color.violet,
              "& svg": { fontSize: 36 },
            }}
          >
            {icon}
          </Box>
          <Typography
            component="h2"
            sx={{ color: brand.color.navy, fontSize: "1.125rem", fontWeight: 600 }}
          >
            {title}
          </Typography>
          <Typography sx={{ color: brand.color.neutral }}>{description}</Typography>
          {action}
        </Stack>
      </CardContent>
    </Card>
  );
}
