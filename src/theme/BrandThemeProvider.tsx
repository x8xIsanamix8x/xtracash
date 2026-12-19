"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ThemeProvider } from "@mui/material";
import { usePathname } from "next/navigation";

import { brandThemes, type BrandId, type BrandThemeConfig } from "./brands";
import { parseStoredBrandId, resolvePreviewBrandOverride } from "./brandResolution";
import { createAppTheme } from "./theme";

const BRAND_STORAGE_KEY = "impulsate:brand";
const PREVIEW_STORAGE_KEY = "impulsate:brand-preview";
const PUBLIC_AUTH_ROUTES = new Set(["/", "/register", "/activate", "/recover-password"]);

export type BrandThemeContextValue = Readonly<{
  brandId: BrandId;
  brand: BrandThemeConfig;
  isPreviewOverride: boolean;
  setBrandId: (brandId: BrandId) => void;
  resetBrand: () => void;
}>;

const BrandThemeContext = createContext<BrandThemeContextValue | null>(null);

function safeReadStorage(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteStorage(storage: Storage, key: string, value: string | null) {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
  } catch {
    // Ignore storage errors (private browsing / restricted context).
  }
}

export function BrandThemeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const [brandId, setBrandIdState] = useState<BrandId>("default");
  const [isPreviewOverride, setIsPreviewOverride] = useState(false);

  useEffect(() => {
    const queryOverride = resolvePreviewBrandOverride(window.location.search);

    if (queryOverride === "reset") {
      safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, null);
      const stored = parseStoredBrandId(safeReadStorage(window.localStorage, BRAND_STORAGE_KEY));
      const frame = window.requestAnimationFrame(() => {
        setIsPreviewOverride(false);
        setBrandIdState(stored);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (queryOverride !== null) {
      safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, queryOverride);
      const frame = window.requestAnimationFrame(() => {
        setIsPreviewOverride(true);
        setBrandIdState(queryOverride);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (process.env.NODE_ENV !== "production") {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get("wallet") === "demo") {
        safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, null);
        const frame = window.requestAnimationFrame(() => {
          setIsPreviewOverride(false);
        });
        return () => window.cancelAnimationFrame(frame);
      }

      const sessionPreview = safeReadStorage(window.sessionStorage, PREVIEW_STORAGE_KEY);
      if (sessionPreview !== null) {
        const parsedSession = parseStoredBrandId(sessionPreview);
        const frame = window.requestAnimationFrame(() => {
          setIsPreviewOverride(true);
          setBrandIdState(parsedSession);
        });
        return () => window.cancelAnimationFrame(frame);
      }

      const envOverride = resolvePreviewBrandOverride("", process.env.NEXT_PUBLIC_BRAND_PREVIEW);
      if (envOverride !== null && envOverride !== "reset") {
        const frame = window.requestAnimationFrame(() => {
          setIsPreviewOverride(true);
          setBrandIdState(envOverride);
        });
        return () => window.cancelAnimationFrame(frame);
      }
    }

    if (PUBLIC_AUTH_ROUTES.has(pathname)) {
      safeWriteStorage(window.localStorage, BRAND_STORAGE_KEY, null);
      const frame = window.requestAnimationFrame(() => setBrandIdState("default"));
      return () => window.cancelAnimationFrame(frame);
    }

    const stored = parseStoredBrandId(safeReadStorage(window.localStorage, BRAND_STORAGE_KEY));
    if (stored !== "default") {
      const frame = window.requestAnimationFrame(() => setBrandIdState(stored));
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [pathname]);

  const brand = brandThemes[brandId];

  useEffect(() => {
    document.documentElement.dataset.brand = brandId;
    const fullMotionPreview = process.env.NODE_ENV !== "production"
      && new URLSearchParams(window.location.search).get("motion") === "full";
    document.documentElement.dataset.homeMotion = fullMotionPreview ? "full" : "system";
    document.body.style.fontFamily = brand.fontFamily;
    document.body.style.backgroundColor = brand.color.background;

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = brand.color.brandDeep;
  }, [brand, brandId, pathname]);

  const setBrandId = useCallback(
    (nextBrandId: BrandId) => {
      safeWriteStorage(window.localStorage, BRAND_STORAGE_KEY, nextBrandId);
      if (isPreviewOverride) return;
      setBrandIdState(nextBrandId);
    },
    [isPreviewOverride],
  );

  const resetBrand = useCallback(() => {
    safeWriteStorage(window.localStorage, BRAND_STORAGE_KEY, null);
    safeWriteStorage(window.sessionStorage, PREVIEW_STORAGE_KEY, null);
    setIsPreviewOverride(false);
    setBrandIdState("default");
  }, []);

  const muiTheme = useMemo(() => createAppTheme(brand), [brand]);

  const contextValue = useMemo<BrandThemeContextValue>(
    () => ({
      brandId,
      brand,
      isPreviewOverride,
      setBrandId,
      resetBrand,
    }),
    [brandId, brand, isPreviewOverride, setBrandId, resetBrand],
  );

  return (
    <BrandThemeContext.Provider value={contextValue}>
      <ThemeProvider theme={muiTheme}>{children}</ThemeProvider>
    </BrandThemeContext.Provider>
  );
}

export function useBrandTheme(): BrandThemeContextValue {
  const context = useContext(BrandThemeContext);
  if (context !== null) return context;

  return {
    brandId: "default",
    brand: brandThemes.default,
    isPreviewOverride: false,
    setBrandId: () => undefined,
    resetBrand: () => undefined,
  };
}
