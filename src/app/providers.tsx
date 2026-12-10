"use client";

import { CssBaseline } from "@mui/material";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import type { ReactNode } from "react";

import { AuthSessionMonitor } from "@/features/auth/session/components/AuthSessionMonitor";
import { PwaProvider } from "@/features/pwa/PwaProvider";
import { TermsGate } from "@/features/terms/TermsGate";
import { BrandThemeProvider } from "@/theme/BrandThemeProvider";

type AppProvidersProps = Readonly<{
  children: ReactNode;
}>;

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <AppRouterCacheProvider>
      <BrandThemeProvider>
        <CssBaseline />
        <PwaProvider>
          <AuthSessionMonitor />
          <TermsGate />
          {children}
        </PwaProvider>
      </BrandThemeProvider>
    </AppRouterCacheProvider>
  );
}
