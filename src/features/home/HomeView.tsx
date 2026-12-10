"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Box, Button, Container, Skeleton, Stack, ThemeProvider, Typography, useTheme } from "@mui/material";

import {
  APP_BOTTOM_NAVIGATION_HEIGHT,
  AppBottomNavigation,
} from "@/components/AppBottomNavigation";
import {
  MasterOnboardingPrompt,
  consumeMasterOnboardingPrompt,
} from "@/features/master-onboarding";
import { sessionExpiredUrl } from "@/lib/accessNotificationNavigation";
import { getUnreadCount, NotificationsServiceError } from "@/features/notifications/services/notifications";
import { syncPushSubscription } from "@/features/notifications/push/pushNotifications";
import { getProfilePersonalInfo, ProfileServiceError } from "@/features/profile/services/profile";
import { PushNotificationsGuide } from "@/features/notifications/push/PushNotificationsGuide";
import { PwaInstallGuide } from "@/features/pwa/PwaInstallGuide";
import { useBrandTheme } from "@/theme/BrandThemeProvider";
import { brandThemes } from "@/theme/brands";

import { NewBusinessHomeDashboard } from "./components/NewBusinessHomeDashboard";
import { newBusinessHomeMocks } from "./data/newBusinessHomeMocks";
import { createNewBusinessHomeViewModel } from "./newBusinessViewModel";
import type { HomeDashboardViewModel, NewBusinessHomeData } from "./newBusinessTypes";
import { getNewBusinessHomeData, getWalletLines, NewBusinessHomeError } from "./services/newBusinessHome";
import {
  walletDemoLines,
  walletDemoSummariesByLine,
  type WalletCompanyLine,
} from "./walletLines";
import { getTimeGreeting } from "./timeGreeting";
import { readActiveLineId, writeActiveLineId, writeActiveLineServiceType } from "./activeLineStorage";
import { canAccessMarketplace } from "./marketplaceAccess";
import type { OnboardingMasterProgress } from "./types";

export function HomeView() {
  const router = useRouter();
  const { brand, setBrandId } = useBrandTheme();
  const appTheme = useTheme();
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showMarketplacePromo, setShowMarketplacePromo] = useState(false);
  const [homeViewModel, setHomeViewModel] = useState<HomeDashboardViewModel | null>(null);
  const [summaryState, setSummaryState] = useState<"loading" | "ready" | "error">("loading");
  const [summaryRetry, setSummaryRetry] = useState(0);
  const [greeting, setGreeting] = useState("Buenos días");
  const [isSummaryLoaded, setIsSummaryLoaded] = useState(false);
  const [isPushGuideFinished, setIsPushGuideFinished] = useState(false);
  const finishPushGuide = useCallback(() => setIsPushGuideFinished(true), []);
  const [masterOnboardingProgress, setMasterOnboardingProgress] = useState<
    OnboardingMasterProgress | null
  >(null);
  const [walletLines, setWalletLines] = useState<readonly WalletCompanyLine[]>([]);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [isSwitchingLine, setIsSwitchingLine] = useState(false);
  const summaryCacheRef = useRef<Map<string, NewBusinessHomeData>>(new Map());
  const switchControllerRef = useRef<AbortController | null>(null);
  const isWalletDemoRef = useRef(false);

  const handleSelectLine = useCallback((lineaId: string) => {
    const selected = walletLines.find((line) => line.lineaId === lineaId);
    if (!selected) return;

    switchControllerRef.current?.abort();
    setActiveLineId(lineaId);
    writeActiveLineId(lineaId);
    writeActiveLineServiceType(selected.empresa.tipoServicio);
    setBrandId(selected.brandId);

    const cached = summaryCacheRef.current.get(lineaId);
    if (cached) {
      setHomeViewModel(createNewBusinessHomeViewModel(cached));
      setIsSwitchingLine(false);
      return;
    }

    if (isWalletDemoRef.current) {
      const demoData = walletDemoSummariesByLine[lineaId];
      if (demoData) {
        summaryCacheRef.current.set(lineaId, demoData);
        setHomeViewModel(createNewBusinessHomeViewModel(demoData));
      }
      setIsSwitchingLine(false);
      return;
    }

    const controller = new AbortController();
    switchControllerRef.current = controller;
    setIsSwitchingLine(true);

    void getNewBusinessHomeData(controller.signal, lineaId)
      .then((data) => {
        if (controller.signal.aborted) return;
        summaryCacheRef.current.set(lineaId, data);
        setHomeViewModel(createNewBusinessHomeViewModel(data));
        setIsSwitchingLine(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof NewBusinessHomeError && error.type === "unauthenticated") {
          router.replace(sessionExpiredUrl);
          return;
        }
        setIsSwitchingLine(false);
      });
  }, [walletLines, setBrandId, router]);

  useEffect(() => {
    const controller = new AbortController();
    const refreshUnreadCount = () => {
      void getUnreadCount(controller.signal)
        .then((count) => {
          if (!controller.signal.aborted) setUnreadNotifications(count);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          if (error instanceof NotificationsServiceError && error.type === "unauthenticated") {
            router.replace(sessionExpiredUrl);
          }
        });
    };
    // IMOV-442: un push que llega con la app abierta (el service worker avisa) y la vuelta de la app a
    // primer plano también actualizan la campana.
    const handleWorkerMessage = (event: MessageEvent) => {
      if ((event.data as { type?: unknown } | null)?.type === "INBOX_UPDATED") refreshUnreadCount();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshUnreadCount();
    };
    refreshUnreadCount();
    void syncPushSubscription();
    window.addEventListener("focus", refreshUnreadCount);
    document.addEventListener("visibilitychange", handleVisibility);
    navigator.serviceWorker?.addEventListener("message", handleWorkerMessage);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refreshUnreadCount);
      document.removeEventListener("visibilitychange", handleVisibility);
      navigator.serviceWorker?.removeEventListener("message", handleWorkerMessage);
    };
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();

    void getProfilePersonalInfo(controller.signal)
      .then(({ email }) => {
        if (!controller.signal.aborted) setShowMarketplacePromo(canAccessMarketplace(email));
      })
      .catch((error: unknown) => {
        if (
          !controller.signal.aborted
          && error instanceof ProfileServiceError
          && error.type === "unauthenticated"
        ) {
          router.replace(sessionExpiredUrl);
        }
      });

    return () => controller.abort();
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(window.location.search);
    const walletMode = params.get("wallet");
    if (process.env.NODE_ENV !== "production" && walletMode === "demo") {
      isWalletDemoRef.current = true;
      queueMicrotask(() => {
        if (!controller.signal.aborted) {
          const initialLine = walletDemoLines[walletDemoLines.length - 1];
          const initialData = walletDemoSummariesByLine[initialLine.lineaId];
          setWalletLines(walletDemoLines);
          setActiveLineId(initialLine.lineaId);
          setBrandId(initialLine.brandId);
          summaryCacheRef.current.set(initialLine.lineaId, initialData);
          setHomeViewModel(createNewBusinessHomeViewModel(initialData));
          setSummaryState("ready");
          setIsSummaryLoaded(true);
        }
      });
      return () => controller.abort();
    }

    const scenario = params.get("scenario");
    const mockScenario = scenario && scenario in newBusinessHomeMocks
      ? scenario as keyof typeof newBusinessHomeMocks
      : null;

    if (process.env.NODE_ENV !== "production" && mockScenario) {
      queueMicrotask(() => {
        if (!controller.signal.aborted) {
          setHomeViewModel(
            createNewBusinessHomeViewModel(newBusinessHomeMocks[mockScenario]),
          );
          setSummaryState("ready");
          setIsSummaryLoaded(true);
        }
      });
      return () => controller.abort();
    }

    void Promise.all([
      getWalletLines(controller.signal).catch(() => [] as WalletCompanyLine[]),
      getNewBusinessHomeData(controller.signal),
    ])
      .then(([lines, defaultData]) => {
        if (controller.signal.aborted) return;
        setWalletLines(lines);
        if (lines.length > 1) {
          const storedId = readActiveLineId();
          const initialLine = (storedId ? lines.find((line) => line.lineaId === storedId) : null) ?? lines[0];
          setActiveLineId(initialLine.lineaId);
          writeActiveLineId(initialLine.lineaId);
          writeActiveLineServiceType(initialLine.empresa.tipoServicio);
          setBrandId(initialLine.brandId);
          void getNewBusinessHomeData(controller.signal, initialLine.lineaId)
            .then((lineData) => {
              if (controller.signal.aborted) return;
              summaryCacheRef.current.set(initialLine.lineaId, lineData);
              setHomeViewModel(createNewBusinessHomeViewModel(lineData));
              setSummaryState("ready");
              setIsSummaryLoaded(true);
            })
            .catch(() => {
              if (controller.signal.aborted) return;
              setHomeViewModel(createNewBusinessHomeViewModel(defaultData));
              setSummaryState("ready");
              setIsSummaryLoaded(true);
            });
          return;
        }
        writeActiveLineId(lines.length === 1 ? lines[0].lineaId : null);
        writeActiveLineServiceType(lines.length === 1 ? lines[0].empresa.tipoServicio : (defaultData.serviceType ?? null));
        const resolvedBrand = lines.length === 1 ? lines[0].brandId : (defaultData.brand ?? "default");
        setBrandId(resolvedBrand);
        setHomeViewModel(createNewBusinessHomeViewModel(defaultData));
        setSummaryState("ready");
        setIsSummaryLoaded(true);
        if (
          defaultData.onboardingMaster
          && defaultData.onboardingMaster.completedPhases <= 2
          && consumeMasterOnboardingPrompt()
        ) {
          setMasterOnboardingProgress(defaultData.onboardingMaster);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof NewBusinessHomeError && error.type === "unauthenticated") {
          router.replace(sessionExpiredUrl);
          return;
        }
        setSummaryState("error");
      });
    return () => {
      controller.abort();
      switchControllerRef.current?.abort();
    };
  }, [summaryRetry, router, setBrandId]);

  useEffect(() => {
    const animationFrame = window.requestAnimationFrame(() => {
      setGreeting(getTimeGreeting(new Date().getHours()));
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, []);

  const canShowGuides = isSummaryLoaded && homeViewModel !== null && masterOnboardingProgress === null;
  // Las tarjetas conservan la paleta de cada empresa, pero el Home multiempresa
  // usa una sola tipografía para que el texto no cambie de tamaño al alternarlas.
  const walletHomeTheme = useMemo(() => ({
    ...appTheme,
    typography: {
      ...appTheme.typography,
      fontFamily: brandThemes.default.fontFamily,
    },
  }), [appTheme]);
  const isMultiCompanyWallet = walletLines.length > 1;

  return (
    <ThemeProvider theme={isMultiCompanyWallet ? walletHomeTheme : appTheme}>
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        fontFamily: isMultiCompanyWallet ? brandThemes.default.fontFamily : brand.fontFamily,
        bgcolor: brand.color.surfaceTint,
        ...(isMultiCompanyWallet && {
          transition: "background-color 900ms ease-in-out",
          "& :is(.MuiTypography-root, .MuiButtonBase-root, .MuiSvgIcon-root, .MuiPaper-root, .MuiBottomNavigation-root)": {
            transition: "background-color 900ms ease-in-out, color 650ms ease-in-out, border-color 900ms ease-in-out, box-shadow 900ms ease-in-out",
          },
          "@media (prefers-reduced-motion: reduce)": {
            'html:not([data-home-motion="full"]) &': {
              transition: "background-color 200ms ease-in-out",
              "& :is(.MuiTypography-root, .MuiButtonBase-root, .MuiSvgIcon-root, .MuiPaper-root, .MuiBottomNavigation-root)": {
                transition: "background-color 200ms ease-in-out, color 200ms ease-in-out, border-color 200ms ease-in-out",
              },
            },
          },
        }),
        pt: "calc(16px + env(safe-area-inset-top))",
        pb: `calc(${APP_BOTTOM_NAVIGATION_HEIGHT + 40}px + env(safe-area-inset-bottom))`,
      }}
    >
      <Container maxWidth="sm" sx={{ px: { xs: 2, sm: 3 } }}>
        {!homeViewModel && summaryState === "loading" && (
          <Stack spacing={2} role="status" aria-label="Cargando tu información">
            <Skeleton variant="rounded" height={48} />
            <Skeleton variant="rounded" height={218} />
            <Skeleton variant="rounded" height={120} />
          </Stack>
        )}
        {!homeViewModel && summaryState === "error" && (
          <Alert
            severity="error"
            action={<Button color="inherit" onClick={() => setSummaryRetry((value) => value + 1)}>Reintentar</Button>}
          >
            No pudimos cargar tu disponible y tus cuotas. Inténtalo de nuevo.
          </Alert>
        )}
        {homeViewModel && summaryState === "loading" && (
          <Typography role="status" sx={{ mb: 1, color: "text.secondary", fontSize: "0.85rem" }}>
            Actualizando tu información…
          </Typography>
        )}
        {homeViewModel && summaryState === "error" && (
          <Alert
            severity="warning"
            sx={{ mb: 2 }}
            action={<Button color="inherit" onClick={() => setSummaryRetry((value) => value + 1)}>Reintentar</Button>}
          >
            No se pudo actualizar tu información. Mostramos los últimos datos cargados.
          </Alert>
        )}
        {homeViewModel && (
          <NewBusinessHomeDashboard
            activeLineId={activeLineId}
            greeting={greeting}
            isSwitchingLine={isSwitchingLine}
            onNotifications={() => router.push("/notifications")}
            onSelectLine={handleSelectLine}
            unreadNotifications={unreadNotifications}
            showMarketplacePromo={showMarketplacePromo}
            viewModel={homeViewModel}
            walletLines={walletLines}
          />
        )}
      </Container>

      <AppBottomNavigation activeItem="home" />
      <PushNotificationsGuide autoOpen={canShowGuides && !isPushGuideFinished} onFinished={finishPushGuide} />
      <PwaInstallGuide autoOpen={canShowGuides && isPushGuideFinished} />
      {masterOnboardingProgress && (
        <MasterOnboardingPrompt
          onClose={() => setMasterOnboardingProgress(null)}
          open
          progress={masterOnboardingProgress}
        />
      )}
    </Box>
    </ThemeProvider>
  );
}
